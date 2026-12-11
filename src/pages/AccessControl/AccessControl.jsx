import { getRbacData, updateOperatorRole } from '../../api/cpms/cpmsApi.js';
import { usePolling } from '../../hooks/usePolling/usePolling.js';
import { useAuth } from '../../context/AuthContext/AuthContext.jsx';
import { useToast } from '../../context/ToastContext/ToastContext.jsx';
import StatusBadge from '../../components/StatusBadge/StatusBadge.jsx';
import Spinner from '../../components/Spinner/Spinner.jsx';
import { timeAgo } from '../../utils/format/format.js';

const PERM_LABELS = [
  ['canControlChargers', 'Remote Start / Stop / Reset'],
  ['canManageSites', 'Manage Sites'],
  ['canManageUsers', 'Manage Users & RFID'],
  ['canManageTariffs', 'Configure Tariffs'],
  ['canManageLoadBalancing', 'Load Balancing Profiles'],
  ['canManageRbac', 'Manage Roles & Operators'],
  ['canManageIntegrations', 'API Keys & Webhooks'],
  ['canExportReports', 'Export Reports & CDRs'],
];

export default function AccessControl() {
  const { data, loading, error, refresh } = usePolling(getRbacData, 20000);
  const { user, can, switchRole } = useAuth();
  const toast = useToast();

  const roles = data?.roles ?? [];
  const operators = data?.operators ?? [];
  const canManageRbac = can('canManageRbac');

  async function handleRoleAssign(operator, nextRoleId) {
    try {
      await updateOperatorRole(operator.id, nextRoleId);
      const roleName = roles.find((r) => r.id === nextRoleId)?.name ?? nextRoleId;
      toast.success(`Assigned ${operator.name} to role "${roleName}".`);
      refresh();
    } catch (err) {
      toast.error(err.message || 'Unable to update operator role.');
    }
  }

  return (
    <>
      <header className="page-header page-header--hero">
        <div>
          <h1>Role-Based Access Control (RBAC)</h1>
          <p>Granular operator permissions, site scopes, and JWT-ready role policies</p>
        </div>
        <span className="chip chip--accent">Active Session: {user.roleName}</span>
      </header>

      <div className="info-banner">
        <span>
          <strong>Live RBAC Preview:</strong> Use the <strong>Role</strong> selector in the top bar
          (or click <em>Preview Role</em> below) to verify how UI controls adapt per role before
          connecting backend JWT claims.
        </span>
      </div>

      {error && (
        <p className="notice" role="alert">
          Unable to load RBAC directory: {error}
        </p>
      )}

      {loading && !data ? (
        <p className="table-empty">
          <Spinner /> Loading roles &amp; operators…
        </p>
      ) : (
        <>
          <div className="section-head">
            <h2>Defined Roles &amp; Permission Matrix</h2>
            <span className="section-head__meta">{roles.length} system roles</span>
          </div>

          <div className="card-grid-2" style={{ marginBottom: 28 }}>
            {roles.map((role) => {
              const isCurrent = user.roleId === role.id;
              return (
                <article key={role.id} className="panel module-card">
                  <div className="module-card__head">
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <h3>{role.name}</h3>
                        {isCurrent && <span className="chip chip--accent">Active</span>}
                      </div>
                      <p className="module-card__sub">{role.description}</p>
                    </div>
                    <span className="chip mono">{role.usersCount} users</span>
                  </div>

                  <div className="chip-list">
                    {PERM_LABELS.map(([key, label]) => {
                      const granted = Boolean(role.permissions?.[key]);
                      return (
                        <span
                          key={key}
                          className={`chip ${granted ? 'chip--accent' : ''}`}
                          style={!granted ? { opacity: 0.45, textDecoration: 'line-through' } : undefined}
                        >
                          {granted ? '✓' : '×'} {label}
                        </span>
                      );
                    })}
                  </div>

                  <div className="module-card__foot">
                    <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)' }}>
                      claim: {role.id}
                    </span>
                    <button
                      type="button"
                      className={`btn btn--sm ${isCurrent ? 'btn--primary' : 'outline'}`}
                      disabled={isCurrent}
                      onClick={() => {
                        switchRole(role.id);
                        toast.info(`Switched active preview role to ${role.name}.`);
                      }}
                    >
                      {isCurrent ? 'Currently Active' : 'Preview Role'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="section-head">
            <h2>CPMS Operators &amp; Team Assignments</h2>
            <span className="section-head__meta">{operators.length} accounts</span>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Operator</th>
                  <th>Assigned Role</th>
                  <th>Site Scope</th>
                  <th>Last Login</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {operators.map((op) => (
                  <tr key={op.id}>
                    <td>
                      <strong>{op.name}</strong>
                      <br />
                      <small>{op.email}</small>
                    </td>
                    <td>
                      <select
                        className="input"
                        style={{ padding: '5px 9px', fontSize: '0.8rem' }}
                        disabled={!canManageRbac}
                        aria-label={`Role for ${op.name}`}
                        value={op.roleId}
                        onChange={(e) => handleRoleAssign(op, e.target.value)}
                      >
                        {roles.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="mono" style={{ fontSize: '0.78rem' }}>
                      {op.siteScope}
                    </td>
                    <td>{timeAgo(op.lastLogin)}</td>
                    <td>
                      <StatusBadge status="Available" label={op.status} size="sm" />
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
