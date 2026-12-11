import { useState } from 'react';
import { getTariffs, saveTariff, toggleTariffActive } from '../../api/cpms/cpmsApi.js';
import { usePolling } from '../../hooks/usePolling/usePolling.js';
import { useAuth } from '../../context/AuthContext/AuthContext.jsx';
import { useToast } from '../../context/ToastContext/ToastContext.jsx';
import StatusBadge from '../../components/StatusBadge/StatusBadge.jsx';
import Spinner from '../../components/Spinner/Spinner.jsx';
import Modal from '../../components/Modal/Modal.jsx';
import { formatCurrency, formatDateTime } from '../../utils/format/format.js';

const EMPTY_TARIFF = {
  id: null,
  name: '',
  type: 'AC Public',
  pricePerKwh: 0.32,
  connectionFee: 0.5,
  idleFeePerMin: 0.15,
  idleGraceMinutes: 15,
  peakWindow: '17:00–21:00 (+15%)',
};

export default function Tariffs() {
  const { data, loading, error, refresh } = usePolling(getTariffs, 20000);
  const { can } = useAuth();
  const toast = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_TARIFF);
  const [saving, setSaving] = useState(false);

  const tariffs = data ?? [];
  const canManage = can('canManageTariffs');

  function openNew() {
    setForm(EMPTY_TARIFF);
    setModalOpen(true);
  }

  function openEdit(tariff) {
    setForm({
      id: tariff.id,
      name: tariff.name,
      type: tariff.type,
      pricePerKwh: tariff.pricePerKwh,
      connectionFee: tariff.connectionFee,
      idleFeePerMin: tariff.idleFeePerMin,
      idleGraceMinutes: tariff.idleGraceMinutes,
      peakWindow: tariff.peakWindow,
    });
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      const res = await saveTariff(form);
      toast.success(`Tariff "${res.name}" (${res.id}) saved.`);
      setModalOpen(false);
      refresh();
    } catch (err) {
      toast.error(err.message || 'Unable to save tariff.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(tariff) {
    try {
      const updated = await toggleTariffActive(tariff.id);
      toast.success(`Tariff ${updated.id} is now ${updated.active ? 'Active' : 'Paused'}.`);
      refresh();
    } catch (err) {
      toast.error(err.message || 'Could not update tariff status.');
    }
  }

  return (
    <>
      <header className="page-header page-header--hero">
        <div>
          <h1>Tariff Configuration</h1>
          <p>Energy pricing rules ($/kWh), connection fees, idle parking fees, and time-of-use windows</p>
        </div>
        <button
          type="button"
          className="btn btn--primary btn--sm"
          disabled={!canManage}
          title={!canManage ? 'Requires Super Admin role' : 'Create new tariff plan'}
          onClick={openNew}
        >
          + New Tariff
        </button>
      </header>

      <div className="info-banner">
        <span>
          <strong>Tariff Engine Ready:</strong> Rates configured here automatically rate Charge
          Detail Records (CDRs) in Sessions &amp; Billing. External payment gateways will connect in
          the backend phase.
        </span>
      </div>

      {error && (
        <p className="notice" role="alert">
          Unable to load tariffs: {error}
        </p>
      )}

      {loading && !data ? (
        <p className="table-empty">
          <Spinner /> Loading tariff schedules…
        </p>
      ) : (
        <div className="card-grid-2">
          {tariffs.map((tariff) => (
            <article key={tariff.id} className="panel module-card">
              <div className="module-card__head">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <h2>{tariff.name}</h2>
                    <span className="chip mono">{tariff.id}</span>
                  </div>
                  <p className="module-card__sub">
                    {tariff.type} · Updated {formatDateTime(tariff.updatedAt)}
                  </p>
                </div>
                <StatusBadge
                  status={tariff.active ? 'Available' : 'Unavailable'}
                  label={tariff.active ? 'Active' : 'Paused'}
                  size="sm"
                />
              </div>

              <div className="kv-grid">
                <div className="kv-item">
                  <span>Energy Rate</span>
                  <strong className="mono">{formatCurrency(tariff.pricePerKwh)} / kWh</strong>
                </div>
                <div className="kv-item">
                  <span>Session Start Fee</span>
                  <strong className="mono">{formatCurrency(tariff.connectionFee)}</strong>
                </div>
                <div className="kv-item">
                  <span>Idle Fee</span>
                  <strong className="mono">
                    {tariff.idleFeePerMin > 0
                      ? `${formatCurrency(tariff.idleFeePerMin)}/min`
                      : 'None'}
                  </strong>
                </div>
                <div className="kv-item">
                  <span>Grace Period</span>
                  <strong className="mono">{tariff.idleGraceMinutes} min</strong>
                </div>
              </div>

              <div style={{ fontSize: '0.8rem', color: 'var(--color-primary)' }}>
                <strong>Time-of-Use Rule:</strong> {tariff.peakWindow}
              </div>

              <div className="module-card__foot">
                <div className="chip-list">
                  {tariff.assignedSites?.length ? (
                    tariff.assignedSites.map((s) => (
                      <span key={s} className="chip mono">
                        {s}
                      </span>
                    ))
                  ) : (
                    <span className="chip">Unassigned</span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn--sm outline"
                    disabled={!canManage}
                    onClick={() => openEdit(tariff)}
                  >
                    Edit Rates
                  </button>
                  <button
                    type="button"
                    className="btn btn--sm"
                    disabled={!canManage}
                    onClick={() => handleToggle(tariff)}
                  >
                    {tariff.active ? 'Pause' : 'Enable'}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        busy={saving}
        onClose={() => setModalOpen(false)}
        title={form.id ? `Edit Tariff ${form.id}` : 'Create Charging Tariff'}
        footer={
          <>
            <button type="button" className="btn outline" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button
              type="submit"
              form="tariff-form"
              className="btn btn--primary"
              disabled={saving || !form.name.trim()}
            >
              {saving ? 'Saving…' : 'Save Tariff'}
            </button>
          </>
        }
      >
        <form id="tariff-form" className="form-grid" onSubmit={handleSave}>
          <div className="form-row-2">
            <label className="field">
              Tariff Name
              <input
                className="input"
                required
                placeholder="e.g. Night Eco AC"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
            <label className="field">
              Category
              <select
                className="input"
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
              >
                <option value="AC Public">AC Public</option>
                <option value="DC Fast">DC Fast</option>
                <option value="Fleet">Fleet</option>
                <option value="Workplace / Visitor">Workplace / Visitor</option>
              </select>
            </label>
          </div>

          <div className="form-row-2">
            <label className="field">
              Energy Price (USD / kWh)
              <input
                className="input mono"
                type="number"
                step="0.01"
                min="0"
                value={form.pricePerKwh}
                onChange={(e) => setForm({ ...form, pricePerKwh: e.target.value })}
              />
            </label>
            <label className="field">
              Connection Fee (USD)
              <input
                className="input mono"
                type="number"
                step="0.05"
                min="0"
                value={form.connectionFee}
                onChange={(e) => setForm({ ...form, connectionFee: e.target.value })}
              />
            </label>
          </div>

          <div className="form-row-2">
            <label className="field">
              Idle Fee (USD / min)
              <input
                className="input mono"
                type="number"
                step="0.05"
                min="0"
                value={form.idleFeePerMin}
                onChange={(e) => setForm({ ...form, idleFeePerMin: e.target.value })}
              />
            </label>
            <label className="field">
              Idle Grace Period (min)
              <input
                className="input mono"
                type="number"
                min="0"
                value={form.idleGraceMinutes}
                onChange={(e) => setForm({ ...form, idleGraceMinutes: e.target.value })}
              />
            </label>
          </div>

          <label className="field">
            Peak / Time-of-Use Rule
            <input
              className="input"
              placeholder="e.g. 17:00–21:00 (+20%)"
              value={form.peakWindow}
              onChange={(e) => setForm({ ...form, peakWindow: e.target.value })}
            />
          </label>
        </form>
      </Modal>
    </>
  );
}
