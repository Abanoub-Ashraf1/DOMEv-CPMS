import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getSites, createSite } from '../../api/cpms/cpmsApi.js';
import { usePolling } from '../../hooks/usePolling/usePolling.js';
import { useAuth } from '../../context/AuthContext/AuthContext.jsx';
import { useToast } from '../../context/ToastContext/ToastContext.jsx';
import StatusBadge from '../../components/StatusBadge/StatusBadge.jsx';
import Spinner from '../../components/Spinner/Spinner.jsx';
import Modal from '../../components/Modal/Modal.jsx';
import { formatKw } from '../../utils/format/format.js';

const INITIAL_FORM = {
  name: '',
  city: '',
  address: '',
  manager: '',
  gridCapacityKw: 200,
  loadBalancingMode: 'Equal Share',
  defaultTariffId: 'TRF-STD',
};

export default function Sites() {
  const { data, loading, error, refresh } = usePolling(getSites, 15000);
  const { can } = useAuth();
  const toast = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  const sites = data ?? [];
  const canManage = can('canManageSites');

  const totalCapacity = sites.reduce((s, site) => s + (site.gridCapacityKw ?? 0), 0);
  const totalLive = sites.reduce((s, site) => s + (site.liveLoadKw ?? 0), 0);
  const totalChargers = sites.reduce((s, site) => s + (site.chargersCount ?? 0), 0);

  async function handleCreate(e) {
    e.preventDefault();
    if (!form.name.trim() || !form.city.trim()) return;
    setSaving(true);
    try {
      await createSite(form);
      toast.success(`Site "${form.name}" registered in DOMEV CPMS.`);
      setForm(INITIAL_FORM);
      setModalOpen(false);
      refresh();
    } catch (err) {
      toast.error(err.message || 'Failed to create site.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <header className="page-header page-header--hero">
        <div>
          <h1>Multi-Site Management</h1>
          <p>Locations, grid capacity budgets, site managers, and per-site charge point fleets</p>
        </div>
        <button
          type="button"
          className="btn btn--primary btn--sm"
          disabled={!canManage}
          title={!canManage ? 'Requires Super Admin role' : 'Add a new charging site'}
          onClick={() => setModalOpen(true)}
        >
          + Add Site
        </button>
      </header>

      {error && (
        <p className="notice" role="alert">
          Unable to load sites: {error}
        </p>
      )}

      <section className="stat-strip" aria-label="Sites summary">
        <div className="panel stat-card">
          <span className="stat-card__label">Active Locations</span>
          <strong className="stat-card__value">{sites.length}</strong>
          <span className="stat-card__sub">Managed charging hubs</span>
        </div>
        <div className="panel stat-card">
          <span className="stat-card__label">Deployed Charge Points</span>
          <strong className="stat-card__value">{totalChargers}</strong>
          <span className="stat-card__sub">Across all registered sites</span>
        </div>
        <div className="panel stat-card">
          <span className="stat-card__label">Total Grid Capacity</span>
          <strong className="stat-card__value mono">{formatKw(totalCapacity)}</strong>
          <span className="stat-card__sub">Combined transformer budget</span>
        </div>
        <div className="panel stat-card">
          <span className="stat-card__label">Live Network Load</span>
          <strong className="stat-card__value mono">{formatKw(totalLive)}</strong>
          <span className="stat-card__sub">
            {totalCapacity ? `${Math.round((totalLive / totalCapacity) * 100)}% of grid cap` : '—'}
          </span>
        </div>
      </section>

      {loading && !data ? (
        <p className="table-empty">
          <Spinner /> Loading sites…
        </p>
      ) : (
        <div className="card-grid-2">
          {sites.map((site) => {
            const loadPct = site.gridCapacityKw
              ? Math.min(100, Math.round((site.liveLoadKw / site.gridCapacityKw) * 100))
              : 0;
            const barTone =
              loadPct > 85
                ? 'util-bar__fill--danger'
                : loadPct > 65
                  ? 'util-bar__fill--warn'
                  : '';

            return (
              <article key={site.id} className="panel module-card">
                <div className="module-card__head">
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <h2>{site.name}</h2>
                      <span className="chip mono">{site.id}</span>
                    </div>
                    <p className="module-card__sub">
                      {site.city} · {site.address}
                    </p>
                  </div>
                  <StatusBadge
                    status={site.status === 'Active' ? 'Available' : 'Preparing'}
                    label={site.status}
                    size="sm"
                  />
                </div>

                <div className="kv-grid">
                  <div className="kv-item">
                    <span>Charge Points</span>
                    <strong>
                      {site.onlineCount}/{site.chargersCount} Online
                    </strong>
                  </div>
                  <div className="kv-item">
                    <span>Active Sessions</span>
                    <strong>{site.activeSessions}</strong>
                  </div>
                  <div className="kv-item">
                    <span>Load Policy</span>
                    <strong>{site.loadBalancingMode}</strong>
                  </div>
                  <div className="kv-item">
                    <span>Default Tariff</span>
                    <strong className="mono">{site.defaultTariffId}</strong>
                  </div>
                </div>

                <div style={{ display: 'grid', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                    <span style={{ color: 'var(--color-text-muted)' }}>Site Power Utilization</span>
                    <strong className="mono">
                      {formatKw(site.liveLoadKw)} / {site.gridCapacityKw} kW ({loadPct}%)
                    </strong>
                  </div>
                  <div className="util-bar">
                    <span className={`util-bar__fill ${barTone}`} style={{ width: `${loadPct}%` }} />
                  </div>
                </div>

                <div className="module-card__foot">
                  <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                    Site Manager: <strong style={{ color: 'var(--color-text)' }}>{site.manager}</strong>
                  </span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Link className="btn btn--sm outline" to={`/chargers?site=${site.id}`}>
                      View Chargers
                    </Link>
                    <Link className="btn btn--sm" to="/load-balancing">
                      Load Settings
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        busy={saving}
        onClose={() => setModalOpen(false)}
        title="Register New Charging Site"
        footer={
          <>
            <button type="button" className="btn outline" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button
              type="submit"
              form="create-site-form"
              className="btn btn--primary"
              disabled={saving || !form.name.trim() || !form.city.trim()}
            >
              {saving ? 'Saving…' : 'Create Site'}
            </button>
          </>
        }
      >
        <form id="create-site-form" className="form-grid" onSubmit={handleCreate}>
          <label className="field">
            Site Name
            <input
              className="input"
              required
              placeholder="e.g. North Airport Express Hub"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <div className="form-row-2">
            <label className="field">
              City / District
              <input
                className="input"
                required
                placeholder="e.g. Heliopolis, Cairo"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
            </label>
            <label className="field">
              Site Manager
              <input
                className="input"
                placeholder="e.g. Mostafa Karim"
                value={form.manager}
                onChange={(e) => setForm({ ...form, manager: e.target.value })}
              />
            </label>
          </div>
          <label className="field">
            Street Address
            <input
              className="input"
              placeholder="Terminal 2 Parking Deck"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </label>
          <div className="form-row-2">
            <label className="field">
              Grid Capacity (kW)
              <input
                className="input mono"
                type="number"
                min={22}
                max={5000}
                value={form.gridCapacityKw}
                onChange={(e) => setForm({ ...form, gridCapacityKw: e.target.value })}
              />
            </label>
            <label className="field">
              Load Balancing Policy
              <select
                className="input"
                value={form.loadBalancingMode}
                onChange={(e) => setForm({ ...form, loadBalancingMode: e.target.value })}
              >
                <option value="Equal Share">Equal Share</option>
                <option value="Priority Fleet">Priority Fleet</option>
                <option value="Peak Shaving">Peak Shaving</option>
                <option value="Manual Cap">Manual Cap</option>
              </select>
            </label>
          </div>
        </form>
      </Modal>
    </>
  );
}
