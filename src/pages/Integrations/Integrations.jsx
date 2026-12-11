import { useState } from 'react';
import {
  getIntegrations,
  createApiKey,
  revokeApiKey,
  toggleWebhook,
  createWebhook,
} from '../../api/cpms/cpmsApi.js';
import { API_BASE_URL, WS_URL, USE_MOCK_DATA } from '../../api/client/apiClient.js';
import { usePolling } from '../../hooks/usePolling/usePolling.js';
import { useAuth } from '../../context/AuthContext/AuthContext.jsx';
import { useToast } from '../../context/ToastContext/ToastContext.jsx';
import StatusBadge from '../../components/StatusBadge/StatusBadge.jsx';
import Spinner from '../../components/Spinner/Spinner.jsx';
import Modal from '../../components/Modal/Modal.jsx';
import { timeAgo } from '../../utils/format/format.js';

export default function Integrations() {
  const { data, loading, error, refresh } = usePolling(getIntegrations, 20000);
  const { can } = useAuth();
  const toast = useToast();

  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [hookModalOpen, setHookModalOpen] = useState(false);
  const [keyForm, setKeyForm] = useState({ name: '', scopes: 'stations:read, sessions:write' });
  const [hookForm, setHookForm] = useState({
    name: '',
    url: '',
    events: 'session.started, session.stopped, charger.faulted',
  });
  const [saving, setSaving] = useState(false);

  const canManage = can('canManageIntegrations');
  const apiKeys = data?.apiKeys ?? [];
  const webhooks = data?.webhooks ?? [];
  const protocols = data?.protocols ?? [];

  async function handleCreateKey(e) {
    e.preventDefault();
    if (!keyForm.name.trim()) return;
    setSaving(true);
    try {
      const scopes = keyForm.scopes
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const created = await createApiKey({ name: keyForm.name.trim(), scopes });
      toast.success(`API key "${created.name}" created (${created.prefix}).`);
      setKeyForm({ name: '', scopes: 'stations:read, sessions:write' });
      setKeyModalOpen(false);
      refresh();
    } catch (err) {
      toast.error(err.message || 'Unable to generate API key.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRevoke(key) {
    try {
      await revokeApiKey(key.id);
      toast.success(`API key "${key.name}" revoked.`);
      refresh();
    } catch (err) {
      toast.error(err.message || 'Could not revoke API key.');
    }
  }

  async function handleCreateHook(e) {
    e.preventDefault();
    if (!hookForm.name.trim() || !hookForm.url.trim()) return;
    setSaving(true);
    try {
      const events = hookForm.events
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const created = await createWebhook({
        name: hookForm.name.trim(),
        url: hookForm.url.trim(),
        events,
      });
      toast.success(`Webhook "${created.name}" registered.`);
      setHookForm({ name: '', url: '', events: 'session.started, session.stopped, charger.faulted' });
      setHookModalOpen(false);
      refresh();
    } catch (err) {
      toast.error(err.message || 'Unable to register webhook.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleHook(hook) {
    try {
      const updated = await toggleWebhook(hook.id);
      toast.success(`Webhook "${updated.name}" is now ${updated.active ? 'Active' : 'Paused'}.`);
      refresh();
    } catch (err) {
      toast.error(err.message || 'Unable to update webhook.');
    }
  }

  return (
    <>
      <header className="page-header page-header--hero">
        <div>
          <h1>API &amp; Third-Party Integrations</h1>
          <p>REST API credentials, event webhooks, OCPI roaming bridge, and backend connection config</p>
        </div>
        <div className="dash__header-actions">
          <button
            type="button"
            className="btn btn--primary btn--sm"
            disabled={!canManage}
            onClick={() => setKeyModalOpen(true)}
          >
            + Generate API Key
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            disabled={!canManage}
            onClick={() => setHookModalOpen(true)}
          >
            + Add Webhook
          </button>
        </div>
      </header>

      <div className="info-banner">
        <div>
          <strong>Backend Handoff Config:</strong> Mode is{' '}
          <code className="mono">{USE_MOCK_DATA ? 'VITE_USE_MOCK=true' : 'LIVE'}</code> · REST Base{' '}
          <code className="mono">{API_BASE_URL}</code> · WebSocket{' '}
          <code className="mono">{WS_URL}</code>
        </div>
        <span className="chip chip--accent">Ready for Backend</span>
      </div>

      {error && (
        <p className="notice" role="alert">
          Unable to load integrations: {error}
        </p>
      )}

      {loading && !data ? (
        <p className="table-empty">
          <Spinner /> Loading API keys &amp; webhooks…
        </p>
      ) : (
        <>
          {/* Protocol Gateways */}
          <div className="section-head">
            <h2>OCPP &amp; OCPI Protocol Gateways</h2>
            <span className="section-head__meta">Hardware &amp; roaming endpoints</span>
          </div>

          <div className="card-grid-3" style={{ marginBottom: 28 }}>
            {protocols.map((proto) => (
              <article key={proto.name} className="panel module-card">
                <div className="module-card__head">
                  <h3>{proto.name}</h3>
                  <span className="chip chip--accent">{proto.connectedNodes} nodes</span>
                </div>
                <code
                  className="mono"
                  style={{
                    fontSize: '0.73rem',
                    padding: '8px 10px',
                    borderRadius: 6,
                    background: 'var(--color-surface-2)',
                    border: '1px solid var(--color-border)',
                    wordBreak: 'break-all',
                  }}
                >
                  {proto.endpoint}
                </code>
                <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                  Status: <strong style={{ color: 'var(--color-text)' }}>{proto.status}</strong>
                </span>
              </article>
            ))}
          </div>

          {/* API Keys */}
          <div className="section-head">
            <h2>API Keys</h2>
            <span className="section-head__meta">{apiKeys.length} keys issued</span>
          </div>

          <div className="table-wrap" style={{ marginBottom: 28 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Application Name</th>
                  <th>Key Prefix</th>
                  <th>Scopes</th>
                  <th>Last Used</th>
                  <th>Status</th>
                  <th className="num">Action</th>
                </tr>
              </thead>
              <tbody>
                {apiKeys.map((key) => {
                  const active = key.status === 'Active';
                  return (
                    <tr key={key.id}>
                      <td>
                        <strong>{key.name}</strong>
                        <br />
                        <small className="mono">{key.id}</small>
                      </td>
                      <td>
                        <code className="chip mono">{key.prefix}</code>
                      </td>
                      <td>
                        <div className="chip-list">
                          {key.scopes.map((sc) => (
                            <span key={sc} className="chip mono">
                              {sc}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td>{key.lastUsed ? timeAgo(key.lastUsed) : 'Never'}</td>
                      <td>
                        <StatusBadge
                          status={active ? 'Available' : 'Faulted'}
                          label={key.status}
                          size="sm"
                        />
                      </td>
                      <td className="num">
                        <button
                          type="button"
                          className="btn btn--sm outline"
                          disabled={!canManage || !active}
                          onClick={() => handleRevoke(key)}
                        >
                          {active ? 'Revoke' : 'Revoked'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Webhooks */}
          <div className="section-head">
            <h2>Event Webhooks</h2>
            <span className="section-head__meta">Outbound real-time event subscriptions</span>
          </div>

          <div className="card-grid-2">
            {webhooks.map((hook) => (
              <article key={hook.id} className="panel module-card">
                <div className="module-card__head">
                  <div>
                    <h3>{hook.name}</h3>
                    <p className="module-card__sub mono" style={{ wordBreak: 'break-all' }}>
                      {hook.url}
                    </p>
                  </div>
                  <StatusBadge
                    status={hook.active ? 'Available' : 'Unavailable'}
                    label={hook.active ? 'Active' : 'Paused'}
                    size="sm"
                  />
                </div>

                <div className="chip-list">
                  {hook.events.map((ev) => (
                    <span key={ev} className="chip mono">
                      {ev}
                    </span>
                  ))}
                </div>

                <div className="module-card__foot">
                  <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                    Success: <strong className="mono">{hook.successRate}%</strong> · Last:{' '}
                    {hook.lastDelivery ? timeAgo(hook.lastDelivery) : 'No deliveries yet'}
                  </span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn--sm outline"
                      disabled={!canManage}
                      onClick={() => toast.info(`Test event dispatched to ${hook.name} (200 OK mock).`)}
                    >
                      Test Ping
                    </button>
                    <button
                      type="button"
                      className="btn btn--sm"
                      disabled={!canManage}
                      onClick={() => handleToggleHook(hook)}
                    >
                      {hook.active ? 'Pause' : 'Enable'}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {/* Create API Key Modal */}
      <Modal
        open={keyModalOpen}
        busy={saving}
        onClose={() => setKeyModalOpen(false)}
        title="Generate Scoped API Key"
        footer={
          <>
            <button type="button" className="btn outline" onClick={() => setKeyModalOpen(false)}>
              Cancel
            </button>
            <button
              type="submit"
              form="api-key-form"
              className="btn btn--primary"
              disabled={saving || !keyForm.name.trim()}
            >
              {saving ? 'Generating…' : 'Generate Key'}
            </button>
          </>
        }
      >
        <form id="api-key-form" className="form-grid" onSubmit={handleCreateKey}>
          <label className="field">
            Integration / Service Name
            <input
              className="input"
              required
              placeholder="e.g. Fleet Telematics Sync"
              value={keyForm.name}
              onChange={(e) => setKeyForm({ ...keyForm, name: e.target.value })}
            />
          </label>
          <label className="field">
            Scopes (comma-separated)
            <input
              className="input mono"
              value={keyForm.scopes}
              onChange={(e) => setKeyForm({ ...keyForm, scopes: e.target.value })}
            />
          </label>
        </form>
      </Modal>

      {/* Create Webhook Modal */}
      <Modal
        open={hookModalOpen}
        busy={saving}
        onClose={() => setHookModalOpen(false)}
        title="Register Outbound Webhook"
        footer={
          <>
            <button type="button" className="btn outline" onClick={() => setHookModalOpen(false)}>
              Cancel
            </button>
            <button
              type="submit"
              form="webhook-form"
              className="btn btn--primary"
              disabled={saving || !hookForm.name.trim() || !hookForm.url.trim()}
            >
              {saving ? 'Saving…' : 'Register Webhook'}
            </button>
          </>
        }
      >
        <form id="webhook-form" className="form-grid" onSubmit={handleCreateHook}>
          <label className="field">
            Webhook Name
            <input
              className="input"
              required
              placeholder="e.g. ERP Invoice Receiver"
              value={hookForm.name}
              onChange={(e) => setHookForm({ ...hookForm, name: e.target.value })}
            />
          </label>
          <label className="field">
            Destination URL
            <input
              className="input mono"
              type="url"
              required
              placeholder="https://api.example.com/webhooks/cpms"
              value={hookForm.url}
              onChange={(e) => setHookForm({ ...hookForm, url: e.target.value })}
            />
          </label>
          <label className="field">
            Subscribed Events (comma-separated)
            <input
              className="input mono"
              value={hookForm.events}
              onChange={(e) => setHookForm({ ...hookForm, events: e.target.value })}
            />
          </label>
        </form>
      </Modal>
    </>
  );
}
