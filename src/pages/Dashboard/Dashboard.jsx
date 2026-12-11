import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useChargers } from '../../hooks/useChargers/useChargers.js';
import { getSites } from '../../api/cpms/cpmsApi.js';
import { usePolling } from '../../hooks/usePolling/usePolling.js';
import { useSimulation } from '../../context/SimulationContext/SimulationContext.jsx';
import { useAuth } from '../../context/AuthContext/AuthContext.jsx';
import { BRAND } from '../../assets/branding/branding.js';
import StatusBadge from '../../components/StatusBadge/StatusBadge.jsx';
import Spinner from '../../components/Spinner/Spinner.jsx';
import RemoteActionModal from '../../components/RemoteActionModal/RemoteActionModal.jsx';
import {
  STATUS_FILTERS,
  deriveStationStatus,
  getPrimaryConnector,
  isOnline,
  formatKw,
  formatKwh,
  formatVolts,
  formatAmps,
  formatSoc,
  formatDurationSeconds,
  timeAgo,
} from '../../utils/format/format.js';
import './Dashboard.css';

export default function Dashboard() {
  const { stations, loading, error, refresh } = useChargers();
  const { data: sitesData } = usePolling(getSites, 20000);
  const { liveSim } = useSimulation();
  const { can } = useAuth();
  const [query, setQuery] = useState('');
  const [siteFilter, setSiteFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [modalAction, setModalAction] = useState(null);
  // Open groups
  const [openMap, setOpenMap] = useState({});
  const isMobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches;

  const sites = sitesData ?? [];
  const canControl = can('canControlChargers');

  const siteScopedStations = useMemo(() => {
    if (siteFilter === 'All') return stations;
    return stations.filter((s) => s.siteId === siteFilter);
  }, [stations, siteFilter]);

  const metrics = useMemo(() => {
    const total = siteScopedStations.length;
    const online = siteScopedStations.filter(isOnline).length;
    const offline = total - online;
    const totalConnectors = siteScopedStations.reduce((sum, s) => sum + s.connectors.length, 0);
    const activeSessions = siteScopedStations.reduce(
      (sum, s) => sum + (isOnline(s) ? s.connectors.filter((c) => c.status === 'Charging').length : 0),
      0
    );
    const totalPowerKw = siteScopedStations.reduce(
      (sum, s) => sum + (isOnline(s) ? s.connectors.reduce((acc, c) => acc + (c.metrics.powerKw ?? 0), 0) : 0),
      0
    );
    const faulted = siteScopedStations.filter((s) => deriveStationStatus(s) === 'Faulted').length;
    return { total, online, offline, totalConnectors, activeSessions, totalPowerKw, faulted };
  }, [siteScopedStations]);

  const statusCounts = useMemo(() => {
    const counts = { All: siteScopedStations.length };
    STATUS_FILTERS.forEach((status) => {
      if (status !== 'All') {
        counts[status] = siteScopedStations.filter((s) => deriveStationStatus(s) === status).length;
      }
    });
    return counts;
  }, [siteScopedStations]);

  const filteredStations = useMemo(() => {
    const q = query.trim().toLowerCase();
    return siteScopedStations.filter((station) => {
      const stationStatus = deriveStationStatus(station);
      const matchesStatus = statusFilter === 'All' || stationStatus === statusFilter;
      const matchesQuery =
        !q ||
        [
          station.id,
          station.name,
          station.location,
          station.siteName,
          station.bootInfo.vendor,
          station.bootInfo.model,
          station.bootInfo.serialNumber,
        ].some((field) => String(field ?? '').toLowerCase().includes(q));
      return matchesStatus && matchesQuery;
    });
  }, [siteScopedStations, query, statusFilter]);

  // Group by site
  const groups = useMemo(() => {
    const map = new Map();
    filteredStations.forEach((s) => {
      if (!map.has(s.siteId)) map.set(s.siteId, { id: s.siteId, name: s.siteName, stations: [] });
      map.get(s.siteId).stations.push(s);
    });
    return [...map.values()];
  }, [filteredStations]);

  const filtersActive = Boolean(query.trim()) || statusFilter !== 'All';

  const isOpen = (id, index) =>
    openMap[id] ?? (filtersActive || !isMobile || index === 0);

  const toggleGroup = (id, index) =>
    setOpenMap((prev) => ({ ...prev, [id]: !isOpen(id, index) }));

  return (
    <>
      <div
        className="dash-bg"
        aria-hidden="true"
        style={{ backgroundImage: `url(${BRAND.heroImage})` }}
      />
      <header className="page-header page-header--hero cpms-hero-split">
        <div className="cpms-hero-copy">
          <span className="cpms-hero-eyebrow mono">DOMEV Charge Point Management System</span>
          <h1>Network Operations Overview</h1>
          <p>
            Real-time charger &amp; connector telemetry, multi-site load monitoring, remote OCPP
            control, and session management across {sites.length || 4} sites.
          </p>
          <div className="dash__header-actions" style={{ marginTop: 4 }}>
            {liveSim && (
              <span className="live-pill">
                <span className="live-pill__dot" aria-hidden="true" />
                Telemetry streaming
              </span>
            )}
            <Link className="btn btn--primary btn--sm" to="/sites">
              Manage Sites
            </Link>
            <Link className="btn btn--ghost btn--sm" to="/transactions">
              Sessions &amp; Billing
            </Link>
            <Link className="btn btn--ghost btn--sm" to="/load-balancing">
              Load Balancing
            </Link>
          </div>
        </div>

      </header>

      {error && (
        <p className="notice" role="alert">
          Unable to load charge points: {error}
        </p>
      )}

      {loading ? (
        <p className="table-empty">
          <Spinner /> Loading CPMS overview…
        </p>
      ) : (
        <>
          {/* KPI cards */}
          <section className="kpi-grid" aria-label="Key performance indicators">
            <article className="panel kpi">
              <div className="kpi__top">
                <span className="kpi__label">Charge Points</span>
                <span className="kpi__tag">{metrics.totalConnectors} Connectors</span>
              </div>
              <strong className="kpi__value">{metrics.total}</strong>
              <span className="kpi__sub">
                {metrics.faulted > 0
                  ? `${metrics.faulted} station${metrics.faulted === 1 ? '' : 's'} reporting fault`
                  : 'All hardware nominal'}
              </span>
            </article>

            <article className="panel kpi" data-status="Available">
              <div className="kpi__top">
                <span className="kpi__label">Online vs. Offline</span>
                <span className="kpi__tag">Connectivity</span>
              </div>
              <div className="kpi__split">
                <strong className="kpi__value kpi__value--online">{metrics.online}</strong>
                <span className="kpi__divider">/</span>
                <strong className="kpi__value kpi__value--offline">{metrics.offline}</strong>
              </div>
              <span className="kpi__sub">
                {metrics.online} Online · {metrics.offline} Offline
              </span>
            </article>

            <article className="panel kpi" data-status="Charging">
              <div className="kpi__top">
                <span className="kpi__label">Active Sessions</span>
                <span className="kpi__tag">Live</span>
              </div>
              <strong className="kpi__value">{metrics.activeSessions}</strong>
              <span className="kpi__sub">
                {metrics.activeSessions > 0 ? 'Delivering energy now' : 'No active sessions'}
              </span>
            </article>

            <article className="panel kpi">
              <div className="kpi__top">
                <span className="kpi__label">Total Live Power</span>
                <span className="kpi__tag">Grid Load</span>
              </div>
              <strong className="kpi__value">{formatKw(metrics.totalPowerKw)}</strong>
              <span className="kpi__sub">Aggregated across active connectors</span>
            </article>
          </section>

          {/* Filters */}
          <section className="filter-bar panel" aria-label="Search and filter charge points">
            <div className="search-field">
              <svg
                className="search-field__icon"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="M21 21l-4.35-4.35" />
              </svg>
              <input
                className="input search-field__input"
                type="search"
                placeholder="Search by Charge Point ID (e.g. CP-002), site, or vendor…"
                aria-label="Search charge points"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <select
              className="input"
              aria-label="Filter by site"
              value={siteFilter}
              onChange={(e) => setSiteFilter(e.target.value)}
            >
              <option value="All">All Sites ({sites.length})</option>
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                </option>
              ))}
            </select>

            <div className="status-pills" role="group" aria-label="Filter by OCPP status">
              {STATUS_FILTERS.map((status) => {
                const active = statusFilter === status;
                return (
                  <button
                    key={status}
                    type="button"
                    className={`status-pill ${active ? 'status-pill--active' : ''}`}
                    data-status={status !== 'All' ? status : undefined}
                    onClick={() => setStatusFilter(status)}
                    aria-pressed={active}
                  >
                    {status !== 'All' && <span className="status-pill__dot" aria-hidden="true" />}
                    <span>{status}</span>
                    <span className="status-pill__count">{statusCounts[status] ?? 0}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Station list */}
          <div className="section-head">
            <h2>Live Charge Points</h2>
            <span className="section-head__meta">
              Showing {filteredStations.length} of {siteScopedStations.length} charge points
            </span>
          </div>

          {filteredStations.length === 0 ? (
            <div className="panel table-empty">
              <span>No charge points match your current search or filter.</span>
              <button
                type="button"
                className="btn btn--sm outline"
                onClick={() => {
                  setQuery('');
                  setSiteFilter('All');
                  setStatusFilter('All');
                }}
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="site-groups">
              {groups.map((group, index) => {
                const open = isOpen(group.id, index);
                const onlineCount = group.stations.filter(isOnline).length;
                const chargingCount = group.stations.filter((s) => deriveStationStatus(s) === 'Charging').length;
                const faultCount = group.stations.filter((s) => deriveStationStatus(s) === 'Faulted').length;
                return (
                  <section key={group.id} className="site-group panel">
                    <button
                      type="button"
                      className="site-group__head"
                      aria-expanded={open}
                      onClick={() => toggleGroup(group.id, index)}
                    >
                      <span className="site-group__title">
                        <strong>{group.name}</strong>
                        <small>
                          {group.stations.length} charger{group.stations.length === 1 ? '' : 's'}
                        </small>
                      </span>
                      <span className="site-group__chips">
                        <span className="chip">
                          {onlineCount}/{group.stations.length} online
                        </span>
                        {chargingCount > 0 && <span className="chip chip--accent">{chargingCount} charging</span>}
                        {faultCount > 0 && <span className="chip chip--danger">{faultCount} fault</span>}
                      </span>
                      <svg
                        className={`site-group__arrow ${open ? 'site-group__arrow--open' : ''}`}
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </button>
                    {open && (
            <div className="station-grid">
              {group.stations.map((station) => {
                const online = isOnline(station);
                const status = deriveStationStatus(station);
                const connector = getPrimaryConnector(station);
                const canStart = canControl && online && ['Available', 'Preparing'].includes(connector?.status);
                const canStop = canControl && online && connector?.status === 'Charging' && Boolean(connector?.transactionId);
                const isFaulted = online && connector?.status === 'Faulted';

                return (
                  <article key={station.id} className="station-card panel" data-status={status}>
                    <div className="station-card__head">
                      <div>
                        <div className="station-card__title-row">
                          <Link to={`/chargers/${station.id}`} className="station-card__id mono">
                            {station.id}
                          </Link>
                          <span className="station-card__ocpp mono">OCPP {station.bootInfo.ocppVersion}</span>
                          <span className="station-card__ocpp mono">Cap {station.maxAllocatedKw} kW</span>
                        </div>
                        <p className="station-card__loc">{station.location}</p>
                      </div>
                      <StatusBadge status={status} />
                    </div>

                    <div className="station-card__hw">
                      <span>
                        {station.bootInfo.vendor} {station.bootInfo.model}
                      </span>
                      <span className="station-card__hb">
                        <span
                          className={`hb-dot ${online ? 'hb-dot--online' : 'hb-dot--offline'}`}
                          aria-hidden="true"
                        />
                        Heartbeat: {timeAgo(station.lastHeartbeat)}
                      </span>
                    </div>

                    {/* Connector pills */}
                    <div className="conn-pills" aria-label="Connectors">
                      {station.connectors.map((c) => {
                        const cStatus = online ? c.status : 'Offline';
                        return (
                          <span key={c.id} className="conn-pill" data-status={cStatus}>
                            <span className="conn-pill__dot" aria-hidden="true" />
                            <span className="mono">#{c.id}</span>
                            <span>{c.type}</span>
                            <span>· {cStatus}</span>
                          </span>
                        );
                      })}
                    </div>

                    {/* Live data */}
                    {status === 'Charging' && connector && (
                      <div className="station-card__telemetry">
                        <div className="telemetry-head">
                          <span className="mono">
                            Session <strong>{connector.transactionId}</strong> · {connector.idTag}
                          </span>
                          <span className="mono telemetry-timer">
                            {formatDurationSeconds(connector.durationSeconds)}
                          </span>
                        </div>
                        <div className="telemetry-grid">
                          <div>
                            <small>Power</small>
                            <strong>{formatKw(connector.metrics.powerKw)}</strong>
                          </div>
                          <div>
                            <small>Energy</small>
                            <strong>{formatKwh(connector.metrics.energyKwh)}</strong>
                          </div>
                          <div>
                            <small>V / A</small>
                            <strong>
                              {formatVolts(connector.metrics.voltage)} · {formatAmps(connector.metrics.current)}
                            </strong>
                          </div>
                          <div>
                            <small>SoC</small>
                            <strong>{formatSoc(connector.metrics.soc)}</strong>
                          </div>
                        </div>
                        <div
                          className="soc-bar"
                          role="progressbar"
                          aria-label={`State of charge ${Math.round(connector.metrics.soc ?? 0)}%`}
                          aria-valuenow={Math.round(connector.metrics.soc ?? 0)}
                          aria-valuemin={0}
                          aria-valuemax={100}
                        >
                          <span style={{ width: `${Math.min(100, connector.metrics.soc ?? 0)}%` }} />
                        </div>
                      </div>
                    )}

                    {status === 'Available' && connector && (
                      <div className="station-card__state-box station-card__state-box--available">
                        <span>Ready for EV session · {station.connectors.length} connector{station.connectors.length > 1 ? 's' : ''}</span>
                        <strong>Rated {connector.maxKw} kW</strong>
                      </div>
                    )}

                    {status === 'Preparing' && connector && (
                      <div className="station-card__state-box station-card__state-box--preparing">
                        <span>EV cable plugged in · Awaiting remote start</span>
                        <strong>{connector.type}</strong>
                      </div>
                    )}

                    {status === 'Faulted' && connector && (
                      <div className="station-card__fault-banner" role="alert">
                        <strong>OCPP Error: {connector.errorCode}</strong>
                        <span>{connector.errorInfo || 'Hardware protection triggered. Reset required.'}</span>
                      </div>
                    )}

                    {!online && (
                      <div className="station-card__state-box station-card__state-box--offline">
                        <span>WebSocket disconnected · Remote commands disabled</span>
                        <strong>Last seen {timeAgo(station.lastHeartbeat)}</strong>
                      </div>
                    )}

                    {/* Buttons */}
                    <div className="station-card__foot">
                      {connector?.status === 'Charging' && online ? (
                        <button
                          type="button"
                          className="btn btn--sm btn--danger"
                          disabled={!canStop}
                          title={!canControl ? 'Current role lacks remote control permission' : 'Stop active charging session'}
                          onClick={() => setModalAction({ type: 'stop', station, connector })}
                        >
                          Stop Session
                        </button>
                      ) : isFaulted ? (
                        <button
                          type="button"
                          className="btn btn--sm btn--warning"
                          disabled={!canControl}
                          title={!canControl ? 'Current role lacks remote control permission' : 'Reset faulted charger'}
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
                          title={
                            !canControl
                              ? 'Current role lacks remote control permission'
                              : !online
                                ? 'Charge point is offline'
                                : 'Start remote charging session'
                          }
                        >
                          Remote Start
                        </button>
                      )}

                      <Link className="btn btn--sm outline" to={`/chargers/${station.id}`}>
                        Inspect →
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}

      <RemoteActionModal
        action={modalAction}
        onClose={() => setModalAction(null)}
        onSuccess={refresh}
      />
    </>
  );
}
