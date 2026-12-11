import { getOperationalReport } from '../../api/cpms/cpmsApi.js';
import { usePolling } from '../../hooks/usePolling/usePolling.js';
import { useToast } from '../../context/ToastContext/ToastContext.jsx';
import Spinner from '../../components/Spinner/Spinner.jsx';
import { formatCurrency, formatKwh } from '../../utils/format/format.js';

export default function Reports() {
  const { data, loading, error } = usePolling(getOperationalReport, 20000);
  const toast = useToast();

  const summary = data?.summary;
  const daily = data?.dailySeries ?? [];
  const bySite = data?.bySite ?? [];

  const maxEnergy = Math.max(1, ...daily.map((d) => d.energyKwh));
  const maxRevenue = Math.max(1, ...daily.map((d) => d.revenue));

  function handleExportReport() {
    if (!bySite.length) return;
    const header = ['SiteID', 'SiteName', 'Sessions', 'EnergyKWh', 'RevenueUSD', 'UptimePct'];
    const lines = bySite.map((s) =>
      [s.siteId, `"${s.siteName}"`, s.sessions, s.energyKwh, s.revenue, `${s.uptimePct}%`].join(',')
    );
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `domev-cpms-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Operational report exported as CSV.');
  }

  return (
    <>
      <header className="page-header page-header--hero">
        <div>
          <h1>Revenue &amp; Operational Reporting</h1>
          <p>Energy throughput, tariff-rated revenue trends, charger availability, and per-site KPIs</p>
        </div>
        <button type="button" className="btn btn--ghost btn--sm" onClick={handleExportReport}>
          Export Site Report CSV
        </button>
      </header>

      {error && (
        <p className="notice" role="alert">
          Unable to load reports: {error}
        </p>
      )}

      {loading && !data ? (
        <p className="table-empty">
          <Spinner /> Compiling operational metrics…
        </p>
      ) : (
        <>
          <section className="stat-strip" aria-label="Operational KPIs">
            <div className="panel stat-card">
              <span className="stat-card__label">7-Day Energy Delivered</span>
              <strong className="stat-card__value mono">
                {summary?.weeklyEnergyKwh?.toLocaleString()} kWh
              </strong>
              <span className="stat-card__sub">Across all sites</span>
            </div>
            <div className="panel stat-card">
              <span className="stat-card__label">7-Day Billed Revenue</span>
              <strong className="stat-card__value mono">
                {formatCurrency(summary?.weeklyRevenue)}
              </strong>
              <span className="stat-card__sub">Tariff-calculated CDR total</span>
            </div>
            <div className="panel stat-card">
              <span className="stat-card__label">Total Sessions</span>
              <strong className="stat-card__value">{summary?.totalSessions}</strong>
              <span className="stat-card__sub">Avg {summary?.avgSessionKwh} kWh / session</span>
            </div>
            <div className="panel stat-card">
              <span className="stat-card__label">Network Uptime</span>
              <strong className="stat-card__value" style={{ color: 'var(--status-available)' }}>
                {summary?.uptimePct}%
              </strong>
              <span className="stat-card__sub">Online charge point availability</span>
            </div>
          </section>

          <section className="card-grid-2" style={{ marginBottom: 24 }}>
            <article className="panel module-card">
              <div className="module-card__head">
                <div>
                  <h2>Daily Energy Delivered (kWh)</h2>
                  <p className="module-card__sub">Rolling 7-day metered throughput</p>
                </div>
                <span className="chip chip--accent mono">kWh</span>
              </div>
              <div className="chart-bars" role="img" aria-label="Daily energy delivered bar chart">
                {daily.map((d) => (
                  <div key={d.day} className="chart-col">
                    <span className="chart-col__val mono">{d.energyKwh}</span>
                    <div
                      className="chart-col__bar"
                      style={{ height: `${Math.round((d.energyKwh / maxEnergy) * 125)}px` }}
                      title={`${d.day}: ${d.energyKwh} kWh (${d.sessions} sessions)`}
                    />
                    <span className="chart-col__label">{d.day}</span>
                  </div>
                ))}
              </div>
            </article>

            <article className="panel module-card">
              <div className="module-card__head">
                <div>
                  <h2>Daily Revenue (USD)</h2>
                  <p className="module-card__sub">Tariff-rated session billing volume</p>
                </div>
                <span className="chip mono">USD</span>
              </div>
              <div className="chart-bars" role="img" aria-label="Daily revenue bar chart">
                {daily.map((d) => (
                  <div key={d.day} className="chart-col">
                    <span className="chart-col__val mono">${d.revenue}</span>
                    <div
                      className="chart-col__bar chart-col__bar--secondary"
                      style={{ height: `${Math.round((d.revenue / maxRevenue) * 125)}px` }}
                      title={`${d.day}: $${d.revenue} (${d.sessions} sessions)`}
                    />
                    <span className="chart-col__label">{d.day}</span>
                  </div>
                ))}
              </div>
            </article>
          </section>

          <div className="section-head">
            <h2>Performance Breakdown by Site</h2>
            <span className="section-head__meta">Live aggregated CDRs &amp; hardware uptime</span>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Site</th>
                  <th className="num">Recorded Sessions</th>
                  <th className="num">Energy Delivered</th>
                  <th className="num">Billed Revenue</th>
                  <th className="num">Hardware Uptime</th>
                </tr>
              </thead>
              <tbody>
                {bySite.map((site) => (
                  <tr key={site.siteId}>
                    <td>
                      <strong>{site.siteName}</strong>
                      <br />
                      <small className="mono">{site.siteId}</small>
                    </td>
                    <td className="num mono">{site.sessions}</td>
                    <td className="num mono">{formatKwh(site.energyKwh)}</td>
                    <td className="num mono">
                      <strong>{formatCurrency(site.revenue)}</strong>
                    </td>
                    <td className="num mono">
                      <span
                        className={`chip ${
                          site.uptimePct >= 90
                            ? 'chip--accent'
                            : site.uptimePct >= 50
                              ? 'chip--warn'
                              : 'chip--danger'
                        }`}
                      >
                        {site.uptimePct}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
