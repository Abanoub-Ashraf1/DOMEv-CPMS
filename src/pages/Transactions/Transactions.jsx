import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getTransactions, stopTransaction } from '../../api/chargers/chargersApi.js';
import { usePolling } from '../../hooks/usePolling/usePolling.js';
import { useAuth } from '../../context/AuthContext/AuthContext.jsx';
import { useToast } from '../../context/ToastContext/ToastContext.jsx';
import StatusBadge from '../../components/StatusBadge/StatusBadge.jsx';
import Spinner from '../../components/Spinner/Spinner.jsx';
import {
  formatDateTime,
  formatDuration,
  formatKwh,
  formatCurrency,
} from '../../utils/format/format.js';
import './Transactions.css';

const STATUS_TONE = {
  Active: 'Charging',
  Completed: 'Available',
  Interrupted: 'Faulted',
};

export default function Transactions() {
  const { data, loading, error, refresh } = usePolling(getTransactions, 15000);
  const { can } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [statusFilter, setStatusFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [stoppingId, setStoppingId] = useState(null);
  const stationParam = params.get('station');

  const canControl = can('canControlChargers');
  const allTransactions = data ?? [];

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allTransactions
      .filter((tx) => {
        const matchesStatus = statusFilter === 'All' || tx.status === statusFilter;
        const matchesStation = !stationParam || tx.stationId === stationParam;
        const matchesQuery =
          !q ||
          [
            tx.id,
            tx.stationId,
            tx.siteId,
            tx.idTag,
            tx.userName,
            tx.tariffName,
            tx.stopReason ?? '',
          ].some((field) => String(field ?? '').toLowerCase().includes(q));
        return matchesStatus && matchesStation && matchesQuery;
      })
      .sort((a, b) => new Date(b.startTime) - new Date(a.startTime));
  }, [allTransactions, statusFilter, stationParam, query]);

  const summary = useMemo(() => {
    const activeCount = rows.filter((t) => t.status === 'Active').length;
    const totalEnergy = rows.reduce((sum, t) => sum + (t.energyKwh ?? 0), 0);
    const totalRevenue = rows.reduce((sum, t) => sum + (t.totalCost ?? 0), 0);
    return { total: rows.length, activeCount, totalEnergy, totalRevenue };
  }, [rows]);

  async function handleQuickStop(tx) {
    setStoppingId(tx.id);
    try {
      await stopTransaction(tx.stationId, { transactionId: tx.id });
      toast.success(`Session ${tx.id} on ${tx.stationId} stopped and CDR finalized.`);
      refresh();
    } catch (err) {
      toast.error(err.message || 'Unable to stop session.');
    } finally {
      setStoppingId(null);
    }
  }

  function handleExportCsv() {
    const header = [
      'TransactionID',
      'SiteID',
      'StationID',
      'Connector',
      'User',
      'IDTag',
      'Tariff',
      'EnergyKWh',
      'TotalCostUSD',
      'BillingStatus',
      'SessionStatus',
      'StopReason',
    ];
    const lines = rows.map((t) =>
      [
        t.id,
        t.siteId,
        t.stationId,
        t.connectorId,
        `"${t.userName ?? ''}"`,
        t.idTag,
        `"${t.tariffName ?? ''}"`,
        t.energyKwh,
        t.totalCost,
        t.billingStatus,
        t.status,
        t.stopReason ?? '',
      ].join(',')
    );
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `domev-cpms-cdrs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${rows.length} Charge Detail Records (CSV).`);
  }

  return (
    <>
      <header className="page-header page-header--hero">
        <div>
          <h1>Sessions &amp; Billing Records</h1>
          <p>
            {stationParam
              ? `Filtered to charge point ${stationParam}`
              : 'Live charging session management, tariff-rated Charge Detail Records (CDRs), and billing ledger'}
          </p>
        </div>
        <div className="dash__header-actions">
          {stationParam && (
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setParams({})}>
              Show all charge points
            </button>
          )}
          <button type="button" className="btn btn--ghost btn--sm" onClick={handleExportCsv}>
            Export CDR CSV
          </button>
        </div>
      </header>

      <div className="info-banner">
        <span>
          <strong>Billing &amp; CDR Ledger:</strong> Session costs are calculated automatically
          from configured tariffs. External payment gateway settlement is deferred for backend
          integration.
        </span>
        <Link className="btn btn--sm outline" to="/tariffs">
          Configure Tariffs
        </Link>
      </div>

      {error && (
        <p className="notice" role="alert">
          Could not load transactions: {error}
        </p>
      )}

      {/* Summary Strip */}
      <section className="stat-strip" aria-label="Sessions and billing summary">
        <div className="panel stat-card">
          <span className="stat-card__label">Sessions Listed</span>
          <strong className="stat-card__value">{summary.total}</strong>
          <span className="stat-card__sub">CDRs matching filters</span>
        </div>
        <div className="panel stat-card">
          <span className="stat-card__label">Active Sessions</span>
          <strong className="stat-card__value tx-stat--active">{summary.activeCount}</strong>
          <span className="stat-card__sub">Currently drawing power</span>
        </div>
        <div className="panel stat-card">
          <span className="stat-card__label">Energy Delivered</span>
          <strong className="stat-card__value mono">{formatKwh(summary.totalEnergy)}</strong>
          <span className="stat-card__sub">Metered across sessions</span>
        </div>
        <div className="panel stat-card">
          <span className="stat-card__label">Billed &amp; Accrued Total</span>
          <strong className="stat-card__value mono">{formatCurrency(summary.totalRevenue)}</strong>
          <span className="stat-card__sub">Tariff-rated amount</span>
        </div>
      </section>

      <div className="toolbar">
        <input
          className="input tx-search"
          type="search"
          placeholder="Search Transaction ID, Driver, RFID Tag, Station, or Tariff…"
          aria-label="Search sessions and billing records"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          className="input"
          aria-label="Filter sessions by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          {['All', 'Active', 'Completed', 'Interrupted'].map((status) => (
            <option key={status} value={status}>
              Status: {status}
            </option>
          ))}
        </select>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Session / Driver</th>
              <th>Charge Point</th>
              <th>Tariff Applied</th>
              <th>Window</th>
              <th className="num">Duration</th>
              <th className="num">Energy</th>
              <th className="num">Billed Total</th>
              <th>Status</th>
              <th>
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((tx) => (
              <tr key={tx.id}>
                <td>
                  <strong className="mono">{tx.id}</strong>
                  <br />
                  <small>
                    {tx.userName} · <span className="mono">{tx.idTag}</span>
                  </small>
                </td>
                <td>
                  <Link to={`/chargers/${tx.stationId}`} className="tx-station-link mono">
                    {tx.stationId}
                  </Link>
                  <br />
                  <small>
                    Connector #{tx.connectorId} · {tx.siteId}
                  </small>
                </td>
                <td>
                  <span>{tx.tariffName}</span>
                  <br />
                  <small className="mono">{formatCurrency(tx.ratePerKwh)}/kWh</small>
                </td>
                <td>
                  {formatDateTime(tx.startTime)}
                  <br />
                  <small>
                    {tx.endTime ? (
                      `Ended ${formatDateTime(tx.endTime)}`
                    ) : (
                      <span className="tx-in-progress">In progress</span>
                    )}
                  </small>
                </td>
                <td className="num mono">
                  {formatDuration(
                    tx.startTime,
                    tx.endTime,
                    tx.status === 'Active' ? tx.durationSeconds : null
                  )}
                </td>
                <td className="num mono">
                  <strong>{formatKwh(tx.energyKwh)}</strong>
                </td>
                <td className="num mono">
                  <strong>{formatCurrency(tx.totalCost)}</strong>
                  <br />
                  <small>{tx.billingStatus}</small>
                </td>
                <td>
                  <StatusBadge
                    status={STATUS_TONE[tx.status] ?? 'Unavailable'}
                    label={tx.status}
                    size="sm"
                  />
                  {tx.stopReason && (
                    <div>
                      <small className="mono">{tx.stopReason}</small>
                    </div>
                  )}
                </td>
                <td className="num">
                  {tx.status === 'Active' ? (
                    <button
                      type="button"
                      className="btn btn--sm btn--danger"
                      disabled={!canControl || stoppingId === tx.id}
                      onClick={() => handleQuickStop(tx)}
                      title={!canControl ? 'Insufficient role permission' : 'Remote stop session'}
                    >
                      {stoppingId === tx.id ? 'Stopping…' : 'Stop'}
                    </button>
                  ) : (
                    <Link className="btn btn--sm outline" to={`/chargers/${tx.stationId}`}>
                      Station
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {loading && !data && (
          <p className="table-empty">
            <Spinner /> Loading sessions &amp; billing records…
          </p>
        )}
        {!loading && rows.length === 0 && (
          <p className="table-empty">No sessions match your current filters.</p>
        )}
      </div>
    </>
  );
}
