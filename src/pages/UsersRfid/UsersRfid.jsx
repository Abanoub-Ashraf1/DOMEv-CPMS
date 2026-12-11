import { useMemo, useState } from 'react';
import { getUsers, createUserRfid, toggleUserRfidStatus } from '../../api/cpms/cpmsApi.js';
import { usePolling } from '../../hooks/usePolling/usePolling.js';
import { useAuth } from '../../context/AuthContext/AuthContext.jsx';
import { useToast } from '../../context/ToastContext/ToastContext.jsx';
import StatusBadge from '../../components/StatusBadge/StatusBadge.jsx';
import Spinner from '../../components/Spinner/Spinner.jsx';
import Modal from '../../components/Modal/Modal.jsx';
import { formatKwh, timeAgo } from '../../utils/format/format.js';

const EMPTY_USER = {
  name: '',
  email: '',
  group: 'Public Driver',
  idTag: '',
  siteScope: 'All Sites',
};

export default function UsersRfid() {
  const { data, loading, error, refresh } = usePolling(getUsers, 15000);
  const { can } = useAuth();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_USER);
  const [saving, setSaving] = useState(false);

  const users = data ?? [];
  const canManage = can('canManageUsers');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      const matchGroup = groupFilter === 'All' || u.group === groupFilter;
      const matchQuery =
        !q ||
        [u.name, u.email, u.idTag, u.group, u.siteScope].some((f) =>
          String(f ?? '').toLowerCase().includes(q)
        );
      return matchGroup && matchQuery;
    });
  }, [users, query, groupFilter]);

  const activeCount = users.filter((u) => u.rfidStatus === 'Active').length;
  const blockedCount = users.filter((u) => u.rfidStatus !== 'Active').length;

  async function handleToggle(user) {
    try {
      const updated = await toggleUserRfidStatus(user.id);
      toast.success(
        `RFID token ${updated.idTag} (${updated.name}) is now ${updated.rfidStatus}.`
      );
      refresh();
    } catch (err) {
      toast.error(err.message || 'Could not update RFID status.');
    }
  }

  async function handleCreate(e) {
    e.preventDefault();
    if (!form.name.trim() || !form.idTag.trim()) return;
    setSaving(true);
    try {
      const created = await createUserRfid(form);
      toast.success(`Issued RFID token ${created.idTag} for ${created.name}.`);
      setForm(EMPTY_USER);
      setModalOpen(false);
      refresh();
    } catch (err) {
      toast.error(err.message || 'Failed to add user/RFID.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <header className="page-header page-header--hero">
        <div>
          <h1>Users &amp; RFID Authorization</h1>
          <p>Driver accounts, fleet RFID cards, OCPP idTag whitelisting, and access revocation</p>
        </div>
        <button
          type="button"
          className="btn btn--primary btn--sm"
          disabled={!canManage}
          title={!canManage ? 'Current role cannot issue RFID tags' : 'Register user & RFID token'}
          onClick={() => setModalOpen(true)}
        >
          + Issue RFID Token
        </button>
      </header>

      {error && (
        <p className="notice" role="alert">
          Unable to load users: {error}
        </p>
      )}

      <section className="stat-strip" aria-label="Users and RFID summary">
        <div className="panel stat-card">
          <span className="stat-card__label">Registered Accounts</span>
          <strong className="stat-card__value">{users.length}</strong>
          <span className="stat-card__sub">Drivers, fleets &amp; staff</span>
        </div>
        <div className="panel stat-card">
          <span className="stat-card__label">Active RFID Tokens</span>
          <strong className="stat-card__value" style={{ color: 'var(--status-available)' }}>
            {activeCount}
          </strong>
          <span className="stat-card__sub">Authorized for OCPP Authorize</span>
        </div>
        <div className="panel stat-card">
          <span className="stat-card__label">Blocked / Revoked</span>
          <strong className="stat-card__value" style={{ color: 'var(--status-faulted)' }}>
            {blockedCount}
          </strong>
          <span className="stat-card__sub">Rejected on RemoteStart / tap</span>
        </div>
      </section>

      <div className="toolbar">
        <input
          className="input"
          style={{ flex: '1 1 280px', maxWidth: 420 }}
          type="search"
          placeholder="Search driver name, email, or RFID ID Tag (e.g. RFID-8842)…"
          aria-label="Search users and RFID tags"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          className="input"
          aria-label="Filter by user group"
          value={groupFilter}
          onChange={(e) => setGroupFilter(e.target.value)}
        >
          {['All', 'Public Driver', 'Corporate Fleet', 'VIP Staff', 'Operator'].map((g) => (
            <option key={g} value={g}>
              Group: {g}
            </option>
          ))}
        </select>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Driver / Account</th>
              <th>RFID / OCPP idTag</th>
              <th>Group</th>
              <th>Site Scope</th>
              <th className="num">Sessions</th>
              <th className="num">Total Energy</th>
              <th>Token Status</th>
              <th>
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((user) => {
              const active = user.rfidStatus === 'Active';
              return (
                <tr key={user.id}>
                  <td>
                    <strong>{user.name}</strong>
                    <br />
                    <small>{user.email}</small>
                  </td>
                  <td>
                    <code className="chip mono">{user.idTag}</code>
                    <br />
                    <small>Last seen {timeAgo(user.lastSeen)}</small>
                  </td>
                  <td>{user.group}</td>
                  <td>
                    <span className="mono" style={{ fontSize: '0.78rem' }}>
                      {user.siteScope}
                    </span>
                  </td>
                  <td className="num mono">{user.sessionsCount}</td>
                  <td className="num mono">{formatKwh(user.totalEnergyKwh)}</td>
                  <td>
                    <StatusBadge
                      status={active ? 'Available' : 'Faulted'}
                      label={user.rfidStatus}
                      size="sm"
                    />
                  </td>
                  <td className="num">
                    <button
                      type="button"
                      className={`btn btn--sm ${active ? 'outline' : 'btn--success'}`}
                      disabled={!canManage}
                      onClick={() => handleToggle(user)}
                      title={!canManage ? 'Insufficient role permission' : undefined}
                    >
                      {active ? 'Block Token' : 'Activate'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {loading && !data && (
          <p className="table-empty">
            <Spinner /> Loading users &amp; RFID directory…
          </p>
        )}
        {!loading && filtered.length === 0 && (
          <p className="table-empty">No users or RFID tags match your filters.</p>
        )}
      </div>

      <Modal
        open={modalOpen}
        busy={saving}
        onClose={() => setModalOpen(false)}
        title="Issue User & RFID Token"
        footer={
          <>
            <button type="button" className="btn outline" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button
              type="submit"
              form="create-rfid-form"
              className="btn btn--primary"
              disabled={saving || !form.name.trim() || !form.idTag.trim()}
            >
              {saving ? 'Issuing…' : 'Save & Authorize'}
            </button>
          </>
        }
      >
        <form id="create-rfid-form" className="form-grid" onSubmit={handleCreate}>
          <label className="field">
            Driver or Vehicle Name
            <input
              className="input"
              required
              placeholder="e.g. Layla Mansour"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <label className="field">
            Email Address
            <input
              className="input"
              type="email"
              required
              placeholder="layla@company.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </label>
          <div className="form-row-2">
            <label className="field">
              OCPP RFID idTag
              <input
                className="input mono"
                required
                placeholder="e.g. RFID-9910"
                value={form.idTag}
                onChange={(e) => setForm({ ...form, idTag: e.target.value })}
              />
            </label>
            <label className="field">
              User Group
              <select
                className="input"
                value={form.group}
                onChange={(e) => setForm({ ...form, group: e.target.value })}
              >
                <option value="Public Driver">Public Driver</option>
                <option value="Corporate Fleet">Corporate Fleet</option>
                <option value="VIP Staff">VIP Staff</option>
                <option value="Operator">Operator</option>
              </select>
            </label>
          </div>
          <label className="field">
            Authorized Site Scope
            <input
              className="input"
              placeholder="All Sites or SITE-01, SITE-03"
              value={form.siteScope}
              onChange={(e) => setForm({ ...form, siteScope: e.target.value })}
            />
          </label>
        </form>
      </Modal>
    </>
  );
}
