import { createContext, useContext, useMemo, useState } from 'react';
import { createMockRoles } from '../../api/mock/mockData.js';
import { SHOW_SYSTEM_MODULES } from '../../app/features.js';

const AuthContext = createContext(null);

const DEFAULT_ROLES = createMockRoles();

const ROLE_PROFILES = {
  super_admin: { name: 'Ahmed Farid', email: 'ahmed.farid@domev.io', siteScope: 'All Sites' },
  site_operator: { name: 'Nadia Hassan', email: 'nadia.hassan@domev.io', siteScope: 'SITE-01, SITE-02' },
  fleet_manager: { name: 'Rana Khaled', email: 'rana.khaled@nilelogistics.eg', siteScope: 'SITE-03' },
  auditor: { name: 'Sami Youssef', email: 'sami.audit@domev.io', siteScope: 'All Sites' },
};

export function useAuth() {
  return useContext(AuthContext);
}

/**
 * Frontend RBAC provider prepared for backend JWT / /auth/me hydration.
 * Allows switching roles in mock mode to verify permission gating across CPMS views.
 */
export function AuthProvider({ children }) {
  const [roleId, setRoleId] = useState(
    () => (SHOW_SYSTEM_MODULES ? localStorage.getItem('cpms-active-role') : null) ?? 'super_admin'
  );

  const switchRole = (nextRoleId) => {
    setRoleId(nextRoleId);
    try {
      localStorage.setItem('cpms-active-role', nextRoleId);
    } catch {
      // ignore
    }
  };

  const value = useMemo(() => {
    const role = DEFAULT_ROLES.find((r) => r.id === roleId) ?? DEFAULT_ROLES[0];
    const profile = ROLE_PROFILES[role.id] ?? ROLE_PROFILES.super_admin;
    return {
      user: { ...profile, roleId: role.id, roleName: role.name },
      role,
      roles: DEFAULT_ROLES,
      switchRole,
      can: (permission) => Boolean(role.permissions?.[permission]),
    };
  }, [roleId]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
