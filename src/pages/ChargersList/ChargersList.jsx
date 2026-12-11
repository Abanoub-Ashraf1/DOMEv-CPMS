import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useChargers } from '../../hooks/useChargers/useChargers.js';
import { getSites } from '../../api/cpms/cpmsApi.js';
import { usePolling } from '../../hooks/usePolling/usePolling.js';
import StatusBadge from '../../components/StatusBadge/StatusBadge.jsx';
import Spinner from '../../components/Spinner/Spinner.jsx';
import {
  STATUS_FILTERS,
  deriveStationStatus,
  isOnline,
  timeAgo,
  formatKw,
} from '../../utils/format/format.js';

export default function ChargersList() {
  const { stations, loading, error } = useChargers();
  const { data: sitesData } = usePolling(getSites, 20000);
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('All');
  const siteParam = params.get('site') ?? 'All';

  const sites = sitesData ?? [];

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stations.filter((s) => {
      const matchesSite = siteParam === 'All' || s.siteId === siteParam;
      const matchesStatus = status === 'All' || deriveStationStatus(s) === status;
      const matchesQuery =
        !q ||
        [
          s.id,
          s.name,
          s.location,
          s.siteName,
          s.bootInfo.vendor,
          s.bootInfo.model,
          s.bootInfo.serialNumber,
        ].some((field) => String(field ?? '').toLowerCase().includes(q));
      return matchesSite && matchesStatus && matchesQuery;
    });
  }, [stations, query, status, siteParam]);

  return (
    <>
      <header className="page-header page-header--hero">
        <div>
          <h1>Charge Points Directory</h1>
          <p>{stations.length} charge points registered in DOMEV CPMS across {sites.length || 4} sites</p>
        </div>
        <Link className="btn btn--ghost btn--sm" to="/load-balancing">
          Power Limits &amp; Load Balancing
        </Link>
      </header>

      {error && (
        <p className="notice" role="alert">
          Could not load charge points: {error}
        </p>
      )}

      <div className="toolbar">
        <input
          className="input"
          style={{ flex: '1 1 280px', maxWidth: 420 }}
          type="search"
          placeholder="Search by Charge Point ID, site, vendor, or serial…"
          aria-label="Search charge points"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          className="input"
          aria-label="Filter by site"
          value={siteParam}
          onChange={(e) => {
            const val = e.target.value;
            setParams(val === 'All' ? {} : { site: val });
          }}
        >
          <option value="All">All Sites</option>
          {sites.map((site) => (
            <option key={site.id} value={site.id}>
              {site.name}
            </option>
          ))}
        </select>
        <select
          className="input"
          aria-label="Filter by status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          {STATUS_FILTERS.map((s) => (
            <option key={s} value={s}>
              Status: {s}
            </option>
          ))}
        </select>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Charge Point</th>
              <th>Site &amp; Tariff</th>
              <th>Hardware (BootNotification)</th>
              <th>Connectors</th>
              <th>Status</th>
              <th>Connectivity</th>
              <th className="num">Live / Cap</th>
              <th>
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((station) => {
              const online = isOnline(station);
              const overall = deriveStationStatus(station);
              const kw = station.connectors.reduce(
                (sum, c) => sum + (online ? c.metrics.powerKw ?? 0 : 0),
                0
              );
              return (
                <tr key={station.id}>
                  <td>
                    <strong className="mono">{station.id}</strong>
                    <br />
                    <small>{station.name}</small>
                  </td>
                  <td>
                    {station.siteName}
                    <br />
                    <small className="mono">
                      {station.siteId} · {station.tariffId}
                    </small>
                  </td>
                  <td>
                    {station.bootInfo.vendor} {station.bootInfo.model}
                    <br />
                    <small className="mono">
                      FW {station.bootInfo.firmwareVersion} · OCPP {station.bootInfo.ocppVersion}
                    </small>
                  </td>
                  <td>
                    <strong>{station.connectors.length}</strong> port{station.connectors.length > 1 ? 's' : ''}
                    <br />
                    <small>{station.connectors[0]?.type}</small>
                  </td>
                  <td>
                    <StatusBadge status={overall} size="sm" />
                  </td>
                  <td>
                    {online ? 'Online' : 'Offline'}
                    <br />
                    <small>Heartbeat {timeAgo(station.lastHeartbeat)}</small>
                  </td>
                  <td className="num mono">
                    <strong>{formatKw(kw)}</strong>
                    <br />
                    <small>Cap {station.maxAllocatedKw} kW</small>
                  </td>
                  <td className="num">
                    <Link className="btn btn--sm outline" to={`/chargers/${station.id}`}>
                      Control &amp; Inspect
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {loading && (
          <p className="table-empty">
            <Spinner /> Loading charge points…
          </p>
        )}
        {!loading && rows.length === 0 && (
          <p className="table-empty">No charge points match your search or filter.</p>
        )}
      </div>
    </>
  );
}
