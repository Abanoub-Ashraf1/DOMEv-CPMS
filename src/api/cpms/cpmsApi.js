/**
 * DOMEV CPMS — Domain API Services
 *
 * Covers Multi-Site Management, Users & RFID, Tariffs, Faults & Diagnostics,
 * Load Balancing, RBAC, Operational Reporting, and API Integrations.
 * Automatically switches between mock store and REST API via VITE_USE_MOCK.
 */

import { USE_MOCK_DATA, wait, apiRequest, notifyMockListeners } from '../client/apiClient.js';
import { getMockStore } from '../chargers/chargersApi.js';

/* ---------- Multi-Site Management ---------- */
export async function getSites() {
  if (!USE_MOCK_DATA) return apiRequest('/sites');
  await wait(80);
  const store = getMockStore();
  return structuredClone(
    store.sites.map((site) => {
      const siteStations = store.stations.filter((s) => s.siteId === site.id);
      const onlineCount = siteStations.filter((s) => s.connectionStatus === 'Online').length;
      const liveLoadKw = siteStations.reduce(
        (sum, s) =>
          sum +
          (s.connectionStatus === 'Online'
            ? s.connectors.reduce((acc, c) => acc + (c.metrics.powerKw ?? 0), 0)
            : 0),
        0
      );
      const activeSessions = siteStations.reduce(
        (sum, s) =>
          sum + (s.connectionStatus === 'Online' ? s.connectors.filter((c) => c.status === 'Charging').length : 0),
        0
      );
      return {
        ...site,
        chargersCount: siteStations.length,
        onlineCount,
        liveLoadKw: +liveLoadKw.toFixed(1),
        activeSessions,
      };
    })
  );
}

export async function createSite(payload) {
  if (!USE_MOCK_DATA) {
    return apiRequest('/sites', { method: 'POST', body: JSON.stringify(payload) });
  }
  await wait(250);
  const store = getMockStore();
  const nextId = `SITE-0${store.sites.length + 1}`;
  const site = {
    id: nextId,
    name: payload.name,
    city: payload.city,
    address: payload.address,
    manager: payload.manager || 'Unassigned',
    timezone: 'Africa/Cairo',
    gridCapacityKw: Number(payload.gridCapacityKw) || 150,
    safetyMarginPct: 10,
    loadBalancingMode: payload.loadBalancingMode || 'Equal Share',
    defaultTariffId: payload.defaultTariffId || 'TRF-STD',
    status: 'Active',
  };
  store.sites.push(site);
  notifyMockListeners();
  return structuredClone(site);
}

export async function updateSiteLoadConfig(siteId, { gridCapacityKw, loadBalancingMode, safetyMarginPct }) {
  if (!USE_MOCK_DATA) {
    return apiRequest(`/sites/${encodeURIComponent(siteId)}/load-balancing`, {
      method: 'PUT',
      body: JSON.stringify({ gridCapacityKw, loadBalancingMode, safetyMarginPct }),
    });
  }
  await wait(250);
  const store = getMockStore();
  const site = store.sites.find((s) => s.id === siteId);
  if (!site) throw new Error(`Site ${siteId} not found.`);
  if (gridCapacityKw != null) site.gridCapacityKw = Number(gridCapacityKw);
  if (loadBalancingMode) site.loadBalancingMode = loadBalancingMode;
  if (safetyMarginPct != null) site.safetyMarginPct = Number(safetyMarginPct);
  notifyMockListeners();
  return structuredClone(site);
}

/* ---------- Users & RFID Management ---------- */
export async function getUsers() {
  if (!USE_MOCK_DATA) return apiRequest('/users');
  await wait(80);
  return structuredClone(getMockStore().users);
}

export async function createUserRfid(payload) {
  if (!USE_MOCK_DATA) {
    return apiRequest('/users', { method: 'POST', body: JSON.stringify(payload) });
  }
  await wait(250);
  const store = getMockStore();
  const user = {
    id: `USR-${101 + store.users.length}`,
    name: payload.name,
    email: payload.email,
    group: payload.group || 'Public Driver',
    idTag: payload.idTag.toUpperCase(),
    rfidStatus: 'Active',
    siteScope: payload.siteScope || 'All Sites',
    sessionsCount: 0,
    totalEnergyKwh: 0,
    lastSeen: new Date().toISOString(),
  };
  store.users.unshift(user);
  notifyMockListeners();
  return structuredClone(user);
}

export async function toggleUserRfidStatus(userId) {
  if (!USE_MOCK_DATA) {
    return apiRequest(`/users/${encodeURIComponent(userId)}/rfid-status`, { method: 'PATCH' });
  }
  await wait(200);
  const store = getMockStore();
  const user = store.users.find((u) => u.id === userId);
  if (!user) throw new Error('User not found.');
  user.rfidStatus = user.rfidStatus === 'Active' ? 'Blocked' : 'Active';
  notifyMockListeners();
  return structuredClone(user);
}

/* ---------- Tariff Configuration ---------- */
export async function getTariffs() {
  if (!USE_MOCK_DATA) return apiRequest('/tariffs');
  await wait(80);
  return structuredClone(getMockStore().tariffs);
}

export async function saveTariff(payload) {
  if (!USE_MOCK_DATA) {
    const method = payload.id ? 'PUT' : 'POST';
    const path = payload.id ? `/tariffs/${encodeURIComponent(payload.id)}` : '/tariffs';
    return apiRequest(path, { method, body: JSON.stringify(payload) });
  }
  await wait(250);
  const store = getMockStore();
  const now = new Date().toISOString();
  if (payload.id) {
    const existing = store.tariffs.find((t) => t.id === payload.id);
    if (existing) {
      Object.assign(existing, {
        ...payload,
        pricePerKwh: Number(payload.pricePerKwh),
        connectionFee: Number(payload.connectionFee),
        idleFeePerMin: Number(payload.idleFeePerMin),
        idleGraceMinutes: Number(payload.idleGraceMinutes),
        updatedAt: now,
      });
      notifyMockListeners();
      return structuredClone(existing);
    }
  }
  const created = {
    id: `TRF-${String(store.tariffs.length + 1).padStart(3, '0')}`,
    name: payload.name,
    type: payload.type || 'AC Public',
    currency: 'USD',
    pricePerKwh: Number(payload.pricePerKwh) || 0.3,
    connectionFee: Number(payload.connectionFee) || 0,
    idleFeePerMin: Number(payload.idleFeePerMin) || 0,
    idleGraceMinutes: Number(payload.idleGraceMinutes) || 15,
    peakWindow: payload.peakWindow || 'Flat rate',
    active: true,
    assignedSites: payload.assignedSites ?? [],
    updatedAt: now,
  };
  store.tariffs.unshift(created);
  notifyMockListeners();
  return structuredClone(created);
}

export async function toggleTariffActive(tariffId) {
  if (!USE_MOCK_DATA) {
    return apiRequest(`/tariffs/${encodeURIComponent(tariffId)}/toggle`, { method: 'PATCH' });
  }
  await wait(150);
  const store = getMockStore();
  const tariff = store.tariffs.find((t) => t.id === tariffId);
  if (!tariff) throw new Error('Tariff not found.');
  tariff.active = !tariff.active;
  tariff.updatedAt = new Date().toISOString();
  notifyMockListeners();
  return structuredClone(tariff);
}

/* ---------- Fault Alerts & Remote Diagnostics ---------- */
export async function getFaults() {
  if (!USE_MOCK_DATA) return apiRequest('/faults');
  await wait(80);
  return structuredClone(getMockStore().faults);
}

export async function resolveFault(faultId) {
  if (!USE_MOCK_DATA) {
    return apiRequest(`/faults/${encodeURIComponent(faultId)}/resolve`, { method: 'POST' });
  }
  await wait(200);
  const store = getMockStore();
  const fault = store.faults.find((f) => f.id === faultId);
  if (!fault) throw new Error('Fault record not found.');
  fault.status = 'Resolved';
  fault.resolvedAt = new Date().toISOString();
  notifyMockListeners();
  return structuredClone(fault);
}

/* ---------- Role-Based Access Control (RBAC) ---------- */
export async function getRbacData() {
  if (!USE_MOCK_DATA) return apiRequest('/rbac');
  await wait(80);
  const store = getMockStore();
  return structuredClone({ roles: store.roles, operators: store.operators });
}

export async function updateOperatorRole(operatorId, roleId) {
  if (!USE_MOCK_DATA) {
    return apiRequest(`/rbac/operators/${encodeURIComponent(operatorId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ roleId }),
    });
  }
  await wait(200);
  const store = getMockStore();
  const op = store.operators.find((o) => o.id === operatorId);
  if (!op) throw new Error('Operator not found.');
  op.roleId = roleId;
  notifyMockListeners();
  return structuredClone(op);
}

/* ---------- API & Third-Party Integrations ---------- */
export async function getIntegrations() {
  if (!USE_MOCK_DATA) return apiRequest('/integrations');
  await wait(80);
  return structuredClone(getMockStore().integrations);
}

export async function createApiKey({ name, scopes }) {
  if (!USE_MOCK_DATA) {
    return apiRequest('/integrations/api-keys', {
      method: 'POST',
      body: JSON.stringify({ name, scopes }),
    });
  }
  await wait(250);
  const store = getMockStore();
  const rand = Math.random().toString(16).slice(2, 6);
  const tail = Math.random().toString(16).slice(2, 6);
  const key = {
    id: `KEY-0${store.integrations.apiKeys.length + 1}`,
    name,
    prefix: `dmv_live_${rand}••••${tail}`,
    scopes: scopes?.length ? scopes : ['stations:read'],
    createdAt: new Date().toISOString(),
    lastUsed: null,
    status: 'Active',
  };
  store.integrations.apiKeys.unshift(key);
  notifyMockListeners();
  return structuredClone(key);
}

export async function revokeApiKey(keyId) {
  if (!USE_MOCK_DATA) {
    return apiRequest(`/integrations/api-keys/${encodeURIComponent(keyId)}`, { method: 'DELETE' });
  }
  await wait(180);
  const store = getMockStore();
  const key = store.integrations.apiKeys.find((k) => k.id === keyId);
  if (key) key.status = 'Revoked';
  notifyMockListeners();
  return structuredClone(key);
}

export async function toggleWebhook(webhookId) {
  if (!USE_MOCK_DATA) {
    return apiRequest(`/integrations/webhooks/${encodeURIComponent(webhookId)}/toggle`, {
      method: 'PATCH',
    });
  }
  await wait(180);
  const store = getMockStore();
  const hook = store.integrations.webhooks.find((w) => w.id === webhookId);
  if (hook) hook.active = !hook.active;
  notifyMockListeners();
  return structuredClone(hook);
}

export async function createWebhook({ name, url, events }) {
  if (!USE_MOCK_DATA) {
    return apiRequest('/integrations/webhooks', {
      method: 'POST',
      body: JSON.stringify({ name, url, events }),
    });
  }
  await wait(250);
  const store = getMockStore();
  const hook = {
    id: `WH-0${store.integrations.webhooks.length + 1}`,
    name,
    url,
    events: events?.length ? events : ['session.started', 'session.stopped'],
    active: true,
    successRate: 100.0,
    lastDelivery: null,
  };
  store.integrations.webhooks.unshift(hook);
  notifyMockListeners();
  return structuredClone(hook);
}

/* ---------- Revenue & Operational Reporting ---------- */
export async function getOperationalReport() {
  if (!USE_MOCK_DATA) return apiRequest('/reports/overview');
  await wait(100);
  const store = getMockStore();
  const totalRevenue = store.transactions.reduce((sum, t) => sum + (t.totalCost ?? 0), 0);
  const totalEnergy = store.transactions.reduce((sum, t) => sum + (t.energyKwh ?? 0), 0);
  const onlineCount = store.stations.filter((s) => s.connectionStatus === 'Online').length;
  const uptimePct = store.stations.length
    ? +((onlineCount / store.stations.length) * 100).toFixed(1)
    : 0;

  const bySite = store.sites.map((site) => {
    const siteTxs = store.transactions.filter((t) => t.siteId === site.id);
    const siteStations = store.stations.filter((s) => s.siteId === site.id);
    const energyKwh = +siteTxs.reduce((s, t) => s + (t.energyKwh ?? 0), 0).toFixed(2);
    const revenue = +siteTxs.reduce((s, t) => s + (t.totalCost ?? 0), 0).toFixed(2);
    const online = siteStations.filter((s) => s.connectionStatus === 'Online').length;
    return {
      siteId: site.id,
      siteName: site.name,
      sessions: siteTxs.length,
      energyKwh,
      revenue,
      uptimePct: siteStations.length ? Math.round((online / siteStations.length) * 100) : 100,
    };
  });

  return structuredClone({
    summary: {
      weeklyEnergyKwh: store.dailySeries.reduce((s, d) => s + d.energyKwh, 0) + Math.round(totalEnergy),
      weeklyRevenue: +(store.dailySeries.reduce((s, d) => s + d.revenue, 0) + totalRevenue).toFixed(2),
      totalSessions: store.dailySeries.reduce((s, d) => s + d.sessions, 0) + store.transactions.length,
      uptimePct,
      avgSessionKwh: store.transactions.length
        ? +(totalEnergy / store.transactions.length).toFixed(1)
        : 0,
    },
    dailySeries: store.dailySeries,
    bySite,
  });
}
