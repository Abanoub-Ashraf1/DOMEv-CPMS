import {
  createMockStations,
  createMockTransactions,
  createMockSites,
  createMockTariffs,
  createMockUsers,
  createMockFaults,
  createMockRoles,
  createMockOperators,
  createMockIntegrations,
  createMockDailySeries,
  IDLE_METRICS,
} from '../mock/mockData.js';
import {
  USE_MOCK_DATA,
  USE_MOCK,
  HANDSHAKE_DELAY_MS,
  wait,
  apiRequest,
  subscribeToMockUpdates,
  notifyMockListeners,
} from '../client/apiClient.js';

export { USE_MOCK_DATA, USE_MOCK, subscribeToMockUpdates };

// Centralized in-memory CPMS mock store (replaced by backend REST + WS when VITE_USE_MOCK=false)
const store = {
  sites: createMockSites(),
  tariffs: createMockTariffs(),
  stations: createMockStations(),
  transactions: createMockTransactions(),
  users: createMockUsers(),
  faults: createMockFaults(),
  roles: createMockRoles(),
  operators: createMockOperators(),
  integrations: createMockIntegrations(),
  dailySeries: createMockDailySeries(),
  nextTxSequence: 9043,
  nextFaultSequence: 205,
};

export function getMockStore() {
  return store;
}

/**
 * Called by the "Simulate Live Metrics" toggle every ~2s to emulate
 * incoming OCPP MeterValues & Heartbeat frames over WebSocket.
 */
export function simulateTelemetryTick(stepSeconds = 2) {
  if (!USE_MOCK_DATA) return;

  store.stations = store.stations.map((station) => {
    if (station.connectionStatus !== 'Online') return station;

    const tariff = store.tariffs.find((t) => t.id === station.tariffId) ?? store.tariffs[0];
    const rate = tariff?.pricePerKwh ?? 0.34;
    const connFee = tariff?.connectionFee ?? 0;

    const updatedConnectors = station.connectors.map((connector) => {
      if (connector.status !== 'Charging') return connector;

      const cap = Math.min(connector.maxKw, station.maxAllocatedKw ?? connector.maxKw);
      const currentPower = connector.metrics.powerKw ?? Math.min(22.0, cap);
      const jitteredPower = Math.max(
        3.5,
        Math.min(cap, +(currentPower + (Math.random() - 0.48) * 1.2).toFixed(1))
      );
      const isDc = connector.type.includes('DC');
      const jitteredVoltage = Math.round((isDc ? 400 : 230) + (Math.random() - 0.5) * 6);
      const jitteredCurrent = +(
        Math.max(6, (jitteredPower * 1000) / Math.max(220, jitteredVoltage))
      ).toFixed(1);

      const energyDelta = +(Math.max(0.08, jitteredPower / 120)).toFixed(2);
      const nextEnergy = +((connector.metrics.energyKwh ?? 0) + energyDelta).toFixed(2);
      const nextSoc = Math.min(100, +((connector.metrics.soc ?? 50) + 0.35).toFixed(2));
      const nextDuration = (connector.durationSeconds ?? 0) + stepSeconds;

      const tx = store.transactions.find((t) => t.id === connector.transactionId);
      if (tx && tx.status === 'Active') {
        tx.energyKwh = nextEnergy;
        tx.durationSeconds = nextDuration;
        tx.energyCost = +(nextEnergy * rate).toFixed(2);
        tx.totalCost = +(tx.energyCost + connFee + (tx.idleFee ?? 0)).toFixed(2);
      }

      return {
        ...connector,
        durationSeconds: nextDuration,
        metrics: {
          powerKw: jitteredPower,
          energyKwh: nextEnergy,
          voltage: jitteredVoltage,
          current: jitteredCurrent,
          soc: nextSoc,
        },
      };
    });

    return {
      ...station,
      lastHeartbeat: new Date().toISOString(),
      connectors: updatedConnectors,
    };
  });

  notifyMockListeners();
}

export async function getStations(siteId = null) {
  if (!USE_MOCK_DATA) {
    const q = siteId ? `?siteId=${encodeURIComponent(siteId)}` : '';
    return apiRequest(`/stations${q}`);
  }
  await wait(100);
  const list = siteId
    ? store.stations.filter((s) => s.siteId === siteId)
    : store.stations;
  return structuredClone(list);
}

export async function getStationById(id) {
  if (!USE_MOCK_DATA) return apiRequest(`/stations/${encodeURIComponent(id)}`);
  await wait(80);
  const found = store.stations.find((s) => s.id === id);
  if (!found) throw new Error(`Charge point ${id} was not found.`);
  return structuredClone(found);
}

export async function getTransactions() {
  if (!USE_MOCK_DATA) return apiRequest('/transactions');
  await wait(100);
  return structuredClone(store.transactions);
}

export async function startTransaction(stationId, { connectorId = 1, idTag = 'OPERATOR-01' } = {}) {
  if (!USE_MOCK_DATA) {
    return apiRequest(`/stations/${encodeURIComponent(stationId)}/remote-start`, {
      method: 'POST',
      body: JSON.stringify({ connectorId, idTag }),
    });
  }

  await wait(HANDSHAKE_DELAY_MS);

  const station = store.stations.find((s) => s.id === stationId);
  if (!station) throw new Error(`Charge point ${stationId} does not exist.`);
  if (station.connectionStatus !== 'Online') {
    throw new Error(`${stationId} is offline. RemoteStartTransaction cannot be delivered.`);
  }
  if (station.availability === 'Inoperative') {
    throw new Error(`${stationId} is marked Inoperative. Change availability to Operative first.`);
  }

  const connector = station.connectors.find((c) => c.id === connectorId);
  if (!connector) throw new Error(`Connector ${connectorId} not found on ${stationId}.`);
  if (!['Available', 'Preparing'].includes(connector.status)) {
    throw new Error(
      `Station rejected RemoteStartTransaction: Connector ${connectorId} is currently ${connector.status}.`
    );
  }

  const matchedUser = store.users.find((u) => u.idTag.toLowerCase() === idTag.toLowerCase());
  if (matchedUser && matchedUser.rfidStatus === 'Blocked') {
    throw new Error(`Authorization rejected: RFID token ${idTag} is currently Blocked.`);
  }

  const tariff = store.tariffs.find((t) => t.id === station.tariffId) ?? store.tariffs[0];
  const txId = `TX-${store.nextTxSequence++}`;
  const nowIso = new Date().toISOString();
  const initialPower = Math.min(connector.maxKw ?? 22, station.maxAllocatedKw ?? 22, connector.type.includes('DC') ? 60 : 22);

  connector.status = 'Charging';
  connector.errorCode = 'NoError';
  connector.errorInfo = null;
  connector.transactionId = txId;
  connector.idTag = idTag;
  connector.sessionStartTime = nowIso;
  connector.durationSeconds = 0;
  connector.metrics = {
    powerKw: initialPower,
    energyKwh: 0.0,
    voltage: connector.type.includes('DC') ? 400 : 230,
    current: +((initialPower * 1000) / (connector.type.includes('DC') ? 400 : 230)).toFixed(1),
    soc: 42,
  };
  station.lastHeartbeat = nowIso;

  store.transactions.unshift({
    id: txId,
    siteId: station.siteId,
    stationId,
    connectorId,
    idTag,
    userName: matchedUser?.name ?? 'Remote Operator Session',
    tariffId: tariff?.id ?? 'TRF-STD',
    tariffName: tariff?.name ?? 'Standard Public AC',
    ratePerKwh: tariff?.pricePerKwh ?? 0.34,
    startTime: nowIso,
    endTime: null,
    durationSeconds: 0,
    energyKwh: 0.0,
    energyCost: 0.0,
    idleFee: 0.0,
    totalCost: tariff?.connectionFee ?? 0,
    billingStatus: 'Accruing',
    stopReason: null,
    status: 'Active',
  });

  notifyMockListeners();
  return { status: 'Accepted', transactionId: txId, station: structuredClone(station) };
}

export async function stopTransaction(stationId, { transactionId } = {}) {
  if (!USE_MOCK_DATA) {
    return apiRequest(`/stations/${encodeURIComponent(stationId)}/remote-stop`, {
      method: 'POST',
      body: JSON.stringify({ transactionId }),
    });
  }

  await wait(HANDSHAKE_DELAY_MS);

  const station = store.stations.find((s) => s.id === stationId);
  if (!station) throw new Error(`Charge point ${stationId} does not exist.`);
  if (station.connectionStatus !== 'Online') {
    throw new Error(`${stationId} is offline. RemoteStopTransaction cannot be delivered.`);
  }

  const connector = station.connectors.find((c) => c.transactionId === transactionId);
  if (!connector) {
    throw new Error(`Active transaction ${transactionId} was not found on ${stationId}.`);
  }

  const nowIso = new Date().toISOString();
  const finalEnergy = connector.metrics.energyKwh ?? 0;
  const finalDuration = connector.durationSeconds ?? 0;

  const tx = store.transactions.find((t) => t.id === transactionId);
  if (tx) {
    tx.status = 'Completed';
    tx.billingStatus = 'Billed';
    tx.endTime = nowIso;
    tx.durationSeconds = finalDuration;
    tx.energyKwh = finalEnergy;
    tx.stopReason = 'Remote';
  }

  connector.status = 'Available';
  connector.transactionId = null;
  connector.idTag = null;
  connector.sessionStartTime = null;
  connector.durationSeconds = null;
  connector.metrics = { ...IDLE_METRICS };
  station.lastHeartbeat = nowIso;

  notifyMockListeners();
  return { status: 'Accepted', transactionId, station: structuredClone(station) };
}

export async function resetCharger(stationId, { type = 'Soft' } = {}) {
  if (!USE_MOCK_DATA) {
    return apiRequest(`/stations/${encodeURIComponent(stationId)}/reset`, {
      method: 'POST',
      body: JSON.stringify({ type }),
    });
  }

  await wait(HANDSHAKE_DELAY_MS);

  const station = store.stations.find((s) => s.id === stationId);
  if (!station) throw new Error(`Charge point ${stationId} does not exist.`);
  if (station.connectionStatus !== 'Online') {
    throw new Error(`${stationId} is offline. ${type} Reset command cannot be delivered.`);
  }

  const nowIso = new Date().toISOString();

  station.connectors.forEach((connector) => {
    if (connector.transactionId) {
      const tx = store.transactions.find((t) => t.id === connector.transactionId);
      if (tx && tx.status === 'Active') {
        tx.status = 'Interrupted';
        tx.billingStatus = 'Pending Review';
        tx.endTime = nowIso;
        tx.durationSeconds = connector.durationSeconds ?? 0;
        tx.energyKwh = connector.metrics.energyKwh ?? 0;
        tx.stopReason = `${type}Reset`;
      }
    }
    connector.status = 'Available';
    connector.errorCode = 'NoError';
    connector.errorInfo = null;
    connector.transactionId = null;
    connector.idTag = null;
    connector.sessionStartTime = null;
    connector.durationSeconds = null;
    connector.metrics = { ...IDLE_METRICS };
  });

  // Resolve open hardware faults on this station
  store.faults.forEach((f) => {
    if (f.stationId === stationId && f.status === 'Open') {
      f.status = 'Resolved';
      f.resolvedAt = nowIso;
    }
  });

  station.lastHeartbeat = nowIso;
  notifyMockListeners();
  return { status: 'Accepted', resetType: type, station: structuredClone(station) };
}

export async function unlockConnector(stationId, { connectorId = 1 } = {}) {
  if (!USE_MOCK_DATA) {
    return apiRequest(`/stations/${encodeURIComponent(stationId)}/unlock-connector`, {
      method: 'POST',
      body: JSON.stringify({ connectorId }),
    });
  }

  await wait(800);
  const station = store.stations.find((s) => s.id === stationId);
  if (!station || station.connectionStatus !== 'Online') {
    throw new Error(`${stationId} is offline. UnlockConnector cannot be delivered.`);
  }
  const connector = station.connectors.find((c) => c.id === connectorId);
  if (!connector) throw new Error(`Connector ${connectorId} not found.`);
  if (connector.status === 'Preparing') {
    connector.status = 'Available';
  }
  station.lastHeartbeat = new Date().toISOString();
  notifyMockListeners();
  return { status: 'Unlocked', stationId, connectorId };
}

export async function changeAvailability(stationId, { type = 'Operative' } = {}) {
  if (!USE_MOCK_DATA) {
    return apiRequest(`/stations/${encodeURIComponent(stationId)}/availability`, {
      method: 'POST',
      body: JSON.stringify({ type }),
    });
  }

  await wait(700);
  const station = store.stations.find((s) => s.id === stationId);
  if (!station || station.connectionStatus !== 'Online') {
    throw new Error(`${stationId} is offline. ChangeAvailability cannot be delivered.`);
  }
  station.availability = type;
  station.connectors.forEach((c) => {
    if (type === 'Inoperative' && c.status === 'Available') {
      c.status = 'Unavailable';
    } else if (type === 'Operative' && c.status === 'Unavailable') {
      c.status = 'Available';
    }
  });
  station.lastHeartbeat = new Date().toISOString();
  notifyMockListeners();
  return { status: 'Accepted', availability: type, station: structuredClone(station) };
}

export async function triggerDiagnostics(stationId) {
  if (!USE_MOCK_DATA) {
    return apiRequest(`/stations/${encodeURIComponent(stationId)}/diagnostics`, {
      method: 'POST',
    });
  }

  await wait(900);
  const station = store.stations.find((s) => s.id === stationId);
  if (!station || station.connectionStatus !== 'Online') {
    throw new Error(`${stationId} is offline. GetDiagnostics request failed.`);
  }
  const filename = `diag_${stationId}_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.tar.gz`;
  notifyMockListeners();
  return { status: 'Uploading', fileName: filename };
}

export async function setChargerPowerLimit(stationId, { maxAllocatedKw }) {
  if (!USE_MOCK_DATA) {
    return apiRequest(`/stations/${encodeURIComponent(stationId)}/charging-profile`, {
      method: 'PUT',
      body: JSON.stringify({ maxAllocatedKw }),
    });
  }

  await wait(350);
  const station = store.stations.find((s) => s.id === stationId);
  if (!station) throw new Error(`Station ${stationId} not found.`);
  station.maxAllocatedKw = Number(maxAllocatedKw);
  station.connectors.forEach((c) => {
    if (c.status === 'Charging' && c.metrics.powerKw > station.maxAllocatedKw) {
      c.metrics.powerKw = station.maxAllocatedKw;
    }
  });
  notifyMockListeners();
  return structuredClone(station);
}

// Compatibility aliases
export const getChargers = getStations;
export const getCharger = getStationById;
