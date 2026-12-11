import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { BRAND } from '../../assets/branding/branding.js';
import { USE_MOCK_DATA } from '../../api/chargers/chargersApi.js';
import { getFaults } from '../../api/cpms/cpmsApi.js';
import { usePolling } from '../../hooks/usePolling/usePolling.js';
import { useSimulation } from '../../context/SimulationContext/SimulationContext.jsx';
import { useAuth } from '../../context/AuthContext/AuthContext.jsx';
import { SHOW_SYSTEM_MODULES } from '../../app/features.js';
import './Layout.css';

const NAV_GROUPS = [
  {
    label: 'Operations',
    items: [
      {
        to: '/',
        label: 'Dashboard',
        end: true,
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="3" width="7" height="9" rx="1" />
            <rect x="14" y="3" width="7" height="5" rx="1" />
            <rect x="14" y="12" width="7" height="9" rx="1" />
            <rect x="3" y="16" width="7" height="5" rx="1" />
          </svg>
        ),
      },
      {
        to: '/chargers',
        label: 'Charge Points',
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
          </svg>
        ),
      },
      {
        to: '/sites',
        label: 'Sites',
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
            <circle cx="12" cy="10" r="3" />
          </svg>
        ),
      },
      {
        to: '/transactions',
        label: 'Sessions & Billing',
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
          </svg>
        ),
      },
      {
        to: '/diagnostics',
        label: 'Faults & Diagnostics',
        badgeKey: 'openFaults',
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
        ),
      },
    ],
  },
  {
    label: 'Management',
    items: [
      {
        to: '/users',
        label: 'Users & RFID',
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
        ),
      },
      {
        to: '/tariffs',
        label: 'Tariffs',
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
            <line x1="7" y1="7" x2="7.01" y2="7" />
          </svg>
        ),
      },
      {
        to: '/load-balancing',
        label: 'Load Balancing',
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="4" y1="21" x2="4" y2="14" />
            <line x1="4" y1="10" x2="4" y2="3" />
            <line x1="12" y1="21" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12" y2="3" />
            <line x1="20" y1="21" x2="20" y2="16" />
            <line x1="20" y1="12" x2="20" y2="3" />
            <line x1="1" y1="14" x2="7" y2="14" />
            <line x1="9" y1="8" x2="15" y2="8" />
            <line x1="17" y1="16" x2="23" y2="16" />
          </svg>
        ),
      },
      {
        to: '/reports',
        label: 'Reports & Analytics',
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="18" y1="20" x2="18" y2="10" />
            <line x1="12" y1="20" x2="12" y2="4" />
            <line x1="6" y1="20" x2="6" y2="14" />
          </svg>
        ),
      },
    ],
  },
  {
    label: 'System',
    hidden: !SHOW_SYSTEM_MODULES,
    items: [
      {
        to: '/access',
        label: 'Access Control (RBAC)',
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
        ),
      },
      {
        to: '/integrations',
        label: 'API & Integrations',
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="16 18 22 12 16 6" />
            <polyline points="8 6 2 12 8 18" />
          </svg>
        ),
      },
    ],
  },
];

export default function Layout() {
  const [theme, setTheme] = useState(() => localStorage.getItem('cpms-theme') ?? 'dark');
  const { liveSim, toggleLiveSim } = useSimulation();
  const { user, roles, switchRole } = useAuth();
  const { data: faults } = usePolling(getFaults, 15000);

  const openFaultsCount = (faults ?? []).filter((f) => f.status === 'Open').length;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('cpms-theme', theme);
  }, [theme]);

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="sidebar__brand">
          <div className="brand-logo-wrap">
            <img
              src={BRAND.logo}
              alt={BRAND.shortName}
              className="brand-logo"
            />
            <span className="brand-pill mono">CPMS</span>
          </div>
          <span className="brand-sub">{BRAND.tagline}</span>
        </div>

        <nav className="sidebar__nav" aria-label="Primary navigation">
          {NAV_GROUPS.filter((group) => !group.hidden).map((group) => (
            <div key={group.label} className="sidebar__group">
              <span className="sidebar__group-label">{group.label}</span>
              <div className="sidebar__group-links">
                {group.items.map((item) => (
                  <NavLink key={item.to} to={item.to} end={item.end} className="sidebar__link">
                    {item.icon}
                    <span className="sidebar__link-text">{item.label}</span>
                    {item.badgeKey === 'openFaults' && openFaultsCount > 0 && (
                      <span className="sidebar__badge mono" aria-label={`${openFaultsCount} open faults`}>
                        {openFaultsCount}
                      </span>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="sidebar__foot">
          <div className="mode-pill" title="Controlled by VITE_USE_MOCK in .env / src/api/client/apiClient.js">
            <span className={`mode-pill__dot ${USE_MOCK_DATA ? 'mode-pill__dot--mock' : 'mode-pill__dot--live'}`} />
            <span>{USE_MOCK_DATA ? 'Mock Data · Backend Ready' : 'Live CPMS Backend'}</span>
          </div>
          <p className="sidebar__hint">DOMEV CPMS · OCPP 1.6J / 2.0.1</p>
        </div>
      </aside>

      <div className="layout__content">
        <header className="topbar">
          <div className="topbar__left">
            <span className="topbar__env">DOMEV CPMS</span>
            <span className="topbar__sep" aria-hidden="true">/</span>
            <span className="topbar__proto mono">OCPP Gateway</span>
          </div>

          <div className="topbar__controls">
            {SHOW_SYSTEM_MODULES && (
            <label className="role-switcher" title="Preview role-based access control permissions">
              <span className="role-switcher__label">Role</span>
              <select
                className="role-switcher__select"
                aria-label="Active RBAC role"
                value={user.roleId}
                onChange={(e) => switchRole(e.target.value)}
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
            )}

            <label className={`sim-toggle ${liveSim ? 'sim-toggle--active' : ''}`} htmlFor="live-sim-toggle">
              <span className="sim-toggle__indicator" aria-hidden="true" />
              <span className="sim-toggle__label">Simulate Live Metrics</span>
              <input
                id="live-sim-toggle"
                type="checkbox"
                role="switch"
                className="sim-toggle__input"
                checked={liveSim}
                onChange={toggleLiveSim}
              />
              <span className="sim-toggle__track" aria-hidden="true">
                <span className="sim-toggle__thumb" />
              </span>
            </label>

            <button
              type="button"
              className="btn btn--sm outline theme-btn"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {theme === 'dark' ? (
                <>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <circle cx="12" cy="12" r="5" />
                    <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
                  </svg>
                  <span>Light</span>
                </>
              ) : (
                <>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                  </svg>
                  <span>Dark</span>
                </>
              )}
            </button>
          </div>
        </header>

        <main className="layout__main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
