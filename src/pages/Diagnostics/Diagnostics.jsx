import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getFaults, resolveFault } from '../../api/cpms/cpmsApi.js';
import { resetCharger, triggerDiagnostics } from '../../api/chargers/chargersApi.js';
import { usePolling } from '../../hooks/usePolling/usePolling.js';
import { useAuth } from '../../context/AuthContext/AuthContext.jsx';
import { useToast } from '../../context/ToastContext/ToastContext.jsx';
import StatusBadge from '../../components/StatusBadge/StatusBadge.jsx';
import Spinner from '../../components/Spinner/Spinner.jsx';
import { formatDateTime, timeAgo } from '../../utils/format/format.js';

const SEVERITY_CHIP = {
  Critical: 'chip--danger',
  High: 'chip--danger',
  Medium: 'chip--warn',
  Low: 'chip--accent',
};

export default function Diagnostics() {
  const { data, loading, error, refresh } = usePolling(getFaults, 15000);
  const { can } = useAuth();
  const toast = useToast();
  const [statusFilter, setStatusFilter] = useState('All');
  const [busyId, setBusyId] = useState(null);

  const faults = data ?? [];
  const canControl = can('canControlChargers');

  const rows = useMemo(() => {
    return faults.filter((f) => statusFilter === 'All' || f.status === statusFilter);
  }, [faults, statusFilter]);

  const openCount = faults.filter((f) => f.status === 'Open').length;
  const criticalCount = faults.filter((f) => f.status === 'Open' && f.severity === 'Critical').length;

  async function handleRemoteReset(fault) {
    setBusyId(fault.id);
    try {
      await resetCharger(fault.stationId, { type: 'Soft' });
      toast.success(`Soft Reset dispatched to ${fault.stationId} — Fault ${fault.id} cleared.`);
      refresh();
    } catch (err) {
      toast.error(err.message || 'Remote reset failed.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleGetDiagnostics(fault) {
    setBusyId(fault.id);
    try {
      const res = await triggerDiagnostics(fault.stationId);
      toast.success(`Diagnostics requested from ${fault.stationId} (${res.fileName}).`);
    } catch (err) {
      toast.error(err.message || 'Unable to collect diagnostics.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleResolve(fault) {
    setBusyId(fault.id);
    try {
      await resolveFault(fault.id);
      toast.success(`Fault ${fault.id} marked as Resolved.`);
      refresh();
    } catch (err) {
      toast.error(err.message || 'Unable to resolve fault.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <header className="page-header page-header--hero">
        <div>
          <h1>Fault Alerts &amp; Remote Diagnostics</h1>
          <p>OCPP error notifications, hardware protection alerts, remote reset recovery, and log retrieval</p>
        </div>
      </header>

      {error && (
        <p className="notice" role="alert">
          Unable to load fault logs: {error}
        </p>
      )}

      <section className="stat-strip" aria-label="Fault diagnostics summary">
        <div className="panel stat-card">
          <span className="stat-card__label">Open Alerts</span>
          <strong className="stat-card__value" style={{ color: openCount ? 'var(--status-faulted)' : 'var(--status-available)' }}>
            {openCount}
          </strong>
          <span className="stat-card__sub">Requiring operator attention</span>
        </div>
        <div className="panel stat-card">
          <span className="stat-card__label">Critical Faults</span>
          <strong className="stat-card__value">{criticalCount}</strong>
          <span className="stat-card__sub">Hardware protection trips</span>
        </div>
        <div className="panel stat-card">
          <span className="stat-card__label">Resolved History</span>
          <strong className="stat-card__value">{faults.length - openCount}</strong>
          <span className="stat-card__sub">Cleared incidents in log</span>
        </div>
      </section>

      <div className="toolbar">
        <select
          className="input"
          aria-label="Filter faults by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="All">Status: All ({faults.length})</option>
          <option value="Open">Status: Open ({openCount})</option>
          <option value="Resolved">Status: Resolved ({faults.length - openCount})</option>
        </select>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Alert ID / Code</th>
              <th>Charge Point &amp; Site</th>
              <th>Severity</th>
              <th>Diagnostic Details</th>
              <th>Detected</th>
              <th>Status</th>
              <th className="num">Remote Diagnostics &amp; Recovery</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((fault) => {
              const isOpen = fault.status === 'Open';
              const busy = busyId === fault.id;
              return (
                <tr key={fault.id}>
                  <td>
                    <strong className="mono">{fault.id}</strong>
                    <br />
                    <code className="mono" style={{ fontSize: '0.75rem', color: 'var(--status-faulted)' }}>
                      {fault.errorCode}
                    </code>
                  </td>
                  <td>
                    <Link to={`/chargers/${fault.stationId}`} className="tx-station-link mono">
                      {fault.stationId}
                    </Link>{' '}
                    {fault.connectorId > 0 && <small className="mono">#{fault.connectorId}</small>}
                    <br />
                    <small>{fault.siteName}</small>
                  </td>
                  <td>
                    <span className={`chip ${SEVERITY_CHIP[fault.severity] ?? ''}`}>
                      {fault.severity}
                    </span>
                  </td>
                  <td style={{ maxWidth: 320 }}>
                    <span>{fault.message}</span>
                    {fault.diagnosticFile && (
                      <div>
                        <small className="mono">Log: {fault.diagnosticFile}</small>
                      </div>
                    )}
                  </td>
                  <td>
                    {timeAgo(fault.detectedAt)}
                    <br />
                    <small>{formatDateTime(fault.detectedAt)}</small>
                  </td>
                  <td>
                    <StatusBadge
                      status={isOpen ? 'Faulted' : 'Available'}
                      label={fault.status}
                      size="sm"
                    />
                  </td>
                  <td className="num">
                    <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className="btn btn--sm outline"
                        disabled={!canControl || busy}
                        onClick={() => handleGetDiagnostics(fault)}
                        title={!canControl ? 'Insufficient role permission' : 'Pull OCPP diagnostics'}
                      >
                        Pull Logs
                      </button>
                      {isOpen && (
                        <>
                          <button
                            type="button"
                            className="btn btn--sm btn--warning"
                            disabled={!canControl || busy}
                            onClick={() => handleRemoteReset(fault)}
                          >
                            Reset CP
                          </button>
                          <button
                            type="button"
                            className="btn btn--sm"
                            disabled={!canControl || busy}
                            onClick={() => handleResolve(fault)}
                          >
                            Resolve
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {loading && !data && (
          <p className="table-empty">
            <Spinner /> Loading fault alerts…
          </p>
        )}
        {!loading && rows.length === 0 && (
          <p className="table-empty">No faults match the selected filter.</p>
        )}
      </div>
    </>
  );
}
