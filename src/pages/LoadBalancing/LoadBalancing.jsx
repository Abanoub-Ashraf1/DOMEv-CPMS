import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getSites, updateSiteLoadConfig } from '../../api/cpms/cpmsApi.js';
import { setChargerPowerLimit } from '../../api/chargers/chargersApi.js';
import { useChargers } from '../../hooks/useChargers/useChargers.js';
import { usePolling } from '../../hooks/usePolling/usePolling.js';
import { useAuth } from '../../context/AuthContext/AuthContext.jsx';
import { useToast } from '../../context/ToastContext/ToastContext.jsx';
import StatusBadge from '../../components/StatusBadge/StatusBadge.jsx';
import Spinner from '../../components/Spinner/Spinner.jsx';
import { deriveStationStatus, formatKw, isOnline } from '../../utils/format/format.js';

const POLICIES = ['Equal Share', 'Priority Fleet', 'Peak Shaving', 'Manual Cap'];

export default function LoadBalancing() {
  const { data: sitesData, loading: sitesLoading, refresh: refreshSites } = usePolling(getSites, 15000);
  const { stations, loading: stationsLoading, refresh: refreshStations } = useChargers();
  const { can } = useAuth();
  const toast = useToast();

  const [busyKey, setBusyKey] = useState(null);
  const [draftLimits, setDraftLimits] = useState({});

  const sites = sitesData ?? [];
  const canManage = can('canManageLoadBalancing');

  async function handlePolicyChange(site, mode) {
    setBusyKey(site.id);
    try {
      await updateSiteLoadConfig(site.id, { loadBalancingMode: mode });
      toast.success(`Updated ${site.name} load balancing policy to "${mode}".`);
      refreshSites();
    } catch (err) {
      toast.error(err.message || 'Could not update load balancing policy.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCapSave(station) {
    const nextCap = Number(draftLimits[station.id] ?? station.maxAllocatedKw);
    if (!Number.isFinite(nextCap) || nextCap < 7) return;
    setBusyKey(station.id);
    try {
      await setChargerPowerLimit(station.id, { maxAllocatedKw: nextCap });
      toast.success(`OCPP SetChargingProfile pushed to ${station.id}: cap set to ${nextCap} kW.`);
      refreshStations();
      refreshSites();
    } catch (err) {
      toast.error(err.message || 'Failed to push smart charging limit.');
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <>
      <header className="page-header page-header--hero">
        <div>
          <h1>Load Balancing &amp; Smart Charging</h1>
          <p>Dynamic site transformer limits, OCPP SetChargingProfile power caps, and peak-shaving policies</p>
        </div>
      </header>

      {!canManage && (
        <div className="info-banner">
          <span>
            <strong>View-only mode:</strong> Switch role to <strong>Super Admin</strong> or{' '}
            <strong>Site Operator</strong> to modify site load policies or push OCPP charging
            profiles.
          </span>
        </div>
      )}

      {sitesLoading && !sitesData ? (
        <p className="table-empty">
          <Spinner /> Loading site power budgets…
        </p>
      ) : (
        <>
          <div className="section-head">
            <h2>Site Grid Capacity &amp; Balancing Policies</h2>
            <span className="section-head__meta">{sites.length} sites monitored</span>
          </div>

          <div className="card-grid-2" style={{ marginBottom: 28 }}>
            {sites.map((site) => {
              const safeLimit = Math.round(site.gridCapacityKw * (1 - (site.safetyMarginPct ?? 10) / 100));
              const pct = site.gridCapacityKw
                ? Math.min(100, Math.round((site.liveLoadKw / site.gridCapacityKw) * 100))
                : 0;
              const tone =
                pct > 85 ? 'util-bar__fill--danger' : pct > 65 ? 'util-bar__fill--warn' : '';

              return (
                <article key={site.id} className="panel module-card">
                  <div className="module-card__head">
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <h3>{site.name}</h3>
                        <span className="chip mono">{site.id}</span>
                      </div>
                      <p className="module-card__sub">
                        Effective Safe Cap: {safeLimit} kW ({site.safetyMarginPct}% safety buffer)
                      </p>
                    </div>
                    <span className="chip chip--accent mono">{formatKw(site.liveLoadKw)} live</span>
                  </div>

                  <div style={{ display: 'grid', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                      <span style={{ color: 'var(--color-text-muted)' }}>Grid Utilization</span>
                      <strong className="mono">
                        {formatKw(site.liveLoadKw)} / {site.gridCapacityKw} kW ({pct}%)
                      </strong>
                    </div>
                    <div className="util-bar">
                      <span className={`util-bar__fill ${tone}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  <div className="module-card__foot">
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.78rem' }}>
                      <span style={{ color: 'var(--color-text-muted)', fontWeight: 600 }}>Policy:</span>
                      <select
                        className="input"
                        style={{ padding: '5px 9px', fontSize: '0.78rem' }}
                        disabled={!canManage || busyKey === site.id}
                        value={site.loadBalancingMode}
                        onChange={(e) => handlePolicyChange(site, e.target.value)}
                      >
                        {POLICIES.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </label>
                    <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                      {site.activeSessions} active session{site.activeSessions === 1 ? '' : 's'}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="section-head">
            <h2>Charge Point Smart Charging Profiles (OCPP SetChargingProfile)</h2>
            <span className="section-head__meta">Individual kW allocation caps</span>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Charge Point</th>
                  <th>Site</th>
                  <th>Status</th>
                  <th className="num">Live Output</th>
                  <th className="num">Hardware Max</th>
                  <th className="num">Allocated Limit (kW)</th>
                  <th className="num">Apply Profile</th>
                </tr>
              </thead>
              <tbody>
                {stations.map((station) => {
                  const online = isOnline(station);
                  const liveKw = station.connectors.reduce(
                    (sum, c) => sum + (online ? c.metrics.powerKw ?? 0 : 0),
                    0
                  );
                  const hwMax = station.connectors.reduce((sum, c) => sum + (c.maxKw ?? 22), 0);
                  const draft = draftLimits[station.id] ?? station.maxAllocatedKw;

                  return (
                    <tr key={station.id}>
                      <td>
                        <Link to={`/chargers/${station.id}`} className="tx-station-link mono">
                          {station.id}
                        </Link>
                        <br />
                        <small>{station.name}</small>
                      </td>
                      <td>
                        {station.siteName}
                        <br />
                        <small className="mono">{station.siteId}</small>
                      </td>
                      <td>
                        <StatusBadge status={deriveStationStatus(station)} size="sm" />
                      </td>
                      <td className="num mono">{formatKw(liveKw)}</td>
                      <td className="num mono">{hwMax} kW</td>
                      <td className="num">
                        <input
                          type="number"
                          className="input mono"
                          style={{ width: 92, textAlign: 'right', padding: '5px 8px' }}
                          min={7}
                          max={hwMax}
                          disabled={!canManage}
                          aria-label={`Power cap for ${station.id}`}
                          value={draft}
                          onChange={(e) =>
                            setDraftLimits((prev) => ({ ...prev, [station.id]: e.target.value }))
                          }
                        />
                      </td>
                      <td className="num">
                        <button
                          type="button"
                          className="btn btn--sm outline"
                          disabled={!canManage || busyKey === station.id}
                          onClick={() => handleCapSave(station)}
                        >
                          {busyKey === station.id ? 'Pushing…' : 'Set Cap'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {stationsLoading && (
              <p className="table-empty">
                <Spinner /> Loading charge points…
              </p>
            )}
          </div>
        </>
      )}
    </>
  );
}
