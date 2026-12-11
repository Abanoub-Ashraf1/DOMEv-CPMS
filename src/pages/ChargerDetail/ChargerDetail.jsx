import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getStationById } from '../../api/chargers/chargersApi.js';
import { usePolling } from '../../hooks/usePolling/usePolling.js';
import { useSimulation } from '../../context/SimulationContext/SimulationContext.jsx';
import { useAuth } from '../../context/AuthContext/AuthContext.jsx';
import Spinner from '../../components/Spinner/Spinner.jsx';
import StatusBadge from '../../components/StatusBadge/StatusBadge.jsx';
import RemoteActionModal from '../../components/RemoteActionModal/RemoteActionModal.jsx';
import {
  deriveStationStatus,
  isOnline,
  timeAgo,
  formatDateTime,
  formatVolts,
  formatAmps,
  formatKw,
  formatKwh,
  formatSoc,
  formatDurationSeconds,
} from '../../utils/format/format.js';
import './ChargerDetail.css';

export default function ChargerDetail() {
  const { id } = useParams();
  const { liveSim } = useSimulation();
  const { can } = useAuth();
  const { data: station, loading, error, refresh } = usePolling(
    () => getStationById(id),
    15000,
    [id]
  );
  const [modalAction, setModalAction] = useState(null);

  const canControl = can('canControlChargers');

  if (loading && !station) {
    return (
      <p className="table-empty">
        <Spinner /> Loading charge point {id}…
      </p>
    );
  }

  if (!station) {
    return (
      <div className="panel" style={{ padding: '24px' }}>
        <p className="notice" role="alert">
          {error ?? `Charge point ${id} was not found.`}
        </p>
        <Link className="btn outline" to="/">
          ← Return to Dashboard
        </Link>
      </div>
    );
  }

  const online = isOnline(station);
  const overallStatus = deriveStationStatus(station);
  const faultedConnector = station.connectors.find((c) => online && c.status === 'Faulted');

  return (
    <>
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/">Dashboard</Link>
        <span aria-hidden="true">/</span>
        <Link to="/chargers">Charge Points</Link>
        <span aria-hidden="true">/</span>
        <span className="mono">{station.id}</span>
      </nav>

      <header className="detail__header page-header--hero">
        <div>
          <div className="detail__title-row">
            <h1 className="mono">{station.id}</h1>
            <StatusBadge status={overallStatus} />
            {station.availability === 'Inoperative' && (
              <span className="chip chip--warn">Maintenance Lock</span>
            )}
            {liveSim && overallStatus === 'Charging' && (
              <span className="detail__live-tag">● Live telemetry</span>
            )}
          </div>
          <p className="detail__subtitle">
            {station.name} · {station.siteName} ({station.siteId})
          </p>
        </div>

        <div className="detail__header-actions">
          <Link className="btn btn--ghost btn--sm" to={`/transactions?station=${station.id}`}>
            Session History
          </Link>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            disabled={!online || !canControl}
            onClick={() => setModalAction({ type: 'diagnostics', station })}
            title={!canControl ? 'Insufficient role permission' : 'Request OCPP GetDiagnostics'}
          >
            Get Diagnostics
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            disabled={!online || !canControl}
            onClick={() => setModalAction({ type: 'availability', station })}
            title={!canControl ? 'Insufficient role permission' : 'Toggle Operative / Inoperative'}
          >
            {station.availability === 'Inoperative' ? 'Set Operative' : 'Set Maintenance'}
          </button>
          <button
            type="button"
            className="btn btn--warning btn--sm"
            disabled={!online || !canControl}
            onClick={() =>
              setModalAction({
                type: 'reset',
                station,
                connector: faultedConnector ?? station.connectors[0],
              })
            }
            title={
              !canControl
                ? 'Insufficient role permission'
                : !online
                  ? 'Charge point is offline — remote reset disabled'
                  : 'Send OCPP Reset command'
            }
          >
            Reset Charger
          </button>
        </div>
      </header>

      {!canControl && (
        <div className="info-banner">
          <span>
            <strong>Read-only control mode:</strong> Your current RBAC role can inspect telemetry
            but cannot issue remote OCPP commands. Switch to <strong>Super Admin</strong> or{' '}
            <strong>Site Operator</strong> to test remote actions.
          </span>
        </div>
      )}

      {error && (
        <p className="notice" role="alert">
          Telemetry sync notice: {error}
        </p>
      )}

      {/* Faulted Alert Banner */}
      {faultedConnector && (
        <div className="alert-banner" role="alert">
          <div className="alert-banner__body">
            <div className="alert-banner__title">
              <span>OCPP Fault Detected — errorCode:</span>
              <code className="mono">"{faultedConnector.errorCode}"</code>
            </div>
            <p className="alert-banner__desc">
              Connector #{faultedConnector.id}:{' '}
              {faultedConnector.errorInfo ||
                'Charge point reported a critical fault state. Inspect hardware and initiate a remote reset.'}
            </p>
          </div>
          <button
            type="button"
            className="btn btn--danger"
            disabled={!canControl}
            onClick={() =>
              setModalAction({
                type: 'reset',
                station,
                connector: faultedConnector,
              })
            }
          >
            Reset Charger
          </button>
        </div>
      )}

      {/* Offline Banner */}
      {!online && (
        <div className="alert-banner alert-banner--offline" role="status">
          <div className="alert-banner__body">
            <div className="alert-banner__title">Charge Point Offline — WebSocket Disconnected</div>
            <p className="alert-banner__desc">
              Last Heartbeat received <strong>{timeAgo(station.lastHeartbeat)}</strong> (
              {formatDateTime(station.lastHeartbeat)}). All remote OCPP control actions are
              disabled until connectivity resumes.
            </p>
          </div>
        </div>
      )}

      {/* BootNotification & CPMS Configuration Panel */}
      <section className="panel detail__boot" aria-labelledby="boot-heading">
        <div className="detail__section-head">
          <div>
            <h2 id="boot-heading">Hardware &amp; CPMS Configuration</h2>
            <p>Latest OCPP BootNotification payload, smart charging cap, and assigned tariff</p>
          </div>
          <span className="detail__conn-pill" data-online={online}>
            <span className="detail__conn-dot" aria-hidden="true" />
            {online ? 'WebSocket Online' : 'Disconnected'}
          </span>
        </div>

        <dl className="boot-grid">
          <div className="boot-item">
            <dt>Vendor &amp; Model</dt>
            <dd>
              {station.bootInfo.vendor} {station.bootInfo.model}
            </dd>
          </div>
          <div className="boot-item">
            <dt>Serial Number</dt>
            <dd className="mono">{station.bootInfo.serialNumber}</dd>
          </div>
          <div className="boot-item">
            <dt>Firmware &amp; Protocol</dt>
            <dd className="mono">
              {station.bootInfo.firmwareVersion} · OCPP {station.bootInfo.ocppVersion}
            </dd>
          </div>
          <div className="boot-item">
            <dt>Meter Type</dt>
            <dd>{station.bootInfo.meterType}</dd>
          </div>
          <div className="boot-item">
            <dt>Assigned Site</dt>
            <dd>
              {station.siteName} <small className="mono">({station.siteId})</small>
            </dd>
          </div>
          <div className="boot-item">
            <dt>Active Tariff</dt>
            <dd className="mono">{station.tariffId}</dd>
          </div>
          <div className="boot-item">
            <dt>Smart Power Cap</dt>
            <dd className="mono">{station.maxAllocatedKw} kW</dd>
          </div>
          <div className="boot-item">
            <dt>Last Heartbeat</dt>
            <dd>
              {timeAgo(station.lastHeartbeat)}{' '}
              <small>({formatDateTime(station.lastHeartbeat)})</small>
            </dd>
          </div>
        </dl>
      </section>

      {/* Connectors & Real-Time MeterValues */}
      <section aria-labelledby="connectors-heading">
        <div className="detail__section-title">
          <h2 id="connectors-heading">Connectors &amp; Real-Time MeterValues</h2>
          <span>
            {station.connectors.length} connector{station.connectors.length > 1 ? 's' : ''} configured
          </span>
        </div>

        <div className="conn-stack">
          {station.connectors.map((connector) => {
            const connStatus = online ? connector.status : 'Offline';
            const canStart = canControl && online && ['Available', 'Preparing'].includes(connector.status);
            const canStop = canControl && online && connector.status === 'Charging' && Boolean(connector.transactionId);
            const isFaulted = online && connector.status === 'Faulted';
            const loadPct = Math.min(
              100,
              ((connector.metrics.powerKw ?? 0) / (connector.maxKw || 22)) * 100
            );
            const socPct = Math.min(100, Math.max(0, connector.metrics.soc ?? 0));

            return (
              <article key={connector.id} className="panel conn-card" data-status={connStatus}>
                <div className="conn-card__top">
                  <div className="conn-card__identity">
                    <div className="conn-card__id-row">
                      <h3>Connector #{connector.id}</h3>
                      <StatusBadge status={connStatus} />
                    </div>
                    <p className="conn-card__meta">
                      {connector.type} · Rated Max {connector.maxKw} kW
                    </p>
                  </div>

                  <div className="conn-card__actions">
                    <button
                      type="button"
                      className="btn btn--sm outline"
                      disabled={!online || !canControl}
                      onClick={() => setModalAction({ type: 'unlock', station, connector })}
                      title="Send OCPP UnlockConnector"
                    >
                      Unlock
                    </button>

                    {connector.status === 'Charging' && online ? (
                      <button
                        type="button"
                        className="btn btn--sm btn--danger"
                        disabled={!canStop}
                        onClick={() => setModalAction({ type: 'stop', station, connector })}
                      >
                        Stop Session
                      </button>
                    ) : isFaulted ? (
                      <button
                        type="button"
                        className="btn btn--sm btn--warning"
                        disabled={!canControl}
                        onClick={() => setModalAction({ type: 'reset', station, connector })}
                      >
                        Reset Charger
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn--sm btn--success"
                        disabled={!canStart}
                        onClick={() => setModalAction({ type: 'start', station, connector })}
                        title={!online ? 'Charge point is offline' : 'Start charging session'}
                      >
                        Remote Start
                      </button>
                    )}
                  </div>
                </div>

                {/* Active Transaction Strip */}
                {connector.status === 'Charging' && connector.transactionId && (
                  <div className="session-strip">
                    <div>
                      <span>Active Transaction</span>
                      <strong className="mono">{connector.transactionId}</strong>
                    </div>
                    <div>
                      <span>Authorized ID Tag</span>
                      <strong className="mono">{connector.idTag}</strong>
                    </div>
                    <div>
                      <span>Started</span>
                      <strong>{formatDateTime(connector.sessionStartTime)}</strong>
                    </div>
                    <div>
                      <span>Session Duration</span>
                      <strong className="mono session-strip__timer">
                        {formatDurationSeconds(connector.durationSeconds)}
                      </strong>
                    </div>
                  </div>
                )}

                {connector.status === 'Preparing' && online && (
                  <div className="preparing-strip">
                    EV connector cable detected and locked. Press <strong>Remote Start</strong>{' '}
                    to send <code className="mono">RemoteStartTransaction</code>.
                  </div>
                )}

                {/* MeterValues Telemetry Grid */}
                <dl className="meter-grid">
                  <div className="meter-tile">
                    <dt>Power Output</dt>
                    <dd className="mono">{formatKw(connector.metrics.powerKw)}</dd>
                  </div>
                  <div className="meter-tile">
                    <dt>Energy Delivered</dt>
                    <dd className="mono">{formatKwh(connector.metrics.energyKwh)}</dd>
                  </div>
                  <div className="meter-tile">
                    <dt>Voltage</dt>
                    <dd className="mono">{formatVolts(connector.metrics.voltage)}</dd>
                  </div>
                  <div className="meter-tile">
                    <dt>Current</dt>
                    <dd className="mono">{formatAmps(connector.metrics.current)}</dd>
                  </div>
                  <div className="meter-tile">
                    <dt>Battery SoC</dt>
                    <dd className="mono">{formatSoc(connector.metrics.soc)}</dd>
                  </div>
                </dl>

                {/* Power Load & SoC Progress Bars */}
                <div className="bars-grid">
                  <div className="bar-block">
                    <div className="bar-block__head">
                      <span>Power Output Load</span>
                      <span className="mono">
                        {formatKw(connector.metrics.powerKw ?? 0)} / {connector.maxKw} kW
                      </span>
                    </div>
                    <div
                      className="meter-bar"
                      role="meter"
                      aria-label="Power load"
                      aria-valuemin={0}
                      aria-valuemax={connector.maxKw}
                      aria-valuenow={Math.round(connector.metrics.powerKw ?? 0)}
                    >
                      <span
                        className={`meter-bar__fill meter-bar__fill--power ${
                          connStatus === 'Charging' ? 'meter-bar__fill--animated' : ''
                        }`}
                        style={{ width: `${loadPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="bar-block">
                    <div className="bar-block__head">
                      <span>EV State of Charge (SoC)</span>
                      <span className="mono">{formatSoc(connector.metrics.soc)}</span>
                    </div>
                    <div
                      className="meter-bar"
                      role="progressbar"
                      aria-label="Battery state of charge"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(socPct)}
                    >
                      <span
                        className="meter-bar__fill meter-bar__fill--soc"
                        style={{ width: `${connector.metrics.soc != null ? socPct : 0}%` }}
                      />
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <RemoteActionModal
        action={modalAction}
        onClose={() => setModalAction(null)}
        onSuccess={refresh}
      />
    </>
  );
}
