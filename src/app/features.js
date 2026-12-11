/**
 * Feature flags.
 *
 * SHOW_SYSTEM_MODULES: Access Control (RBAC), API & Integrations and the
 * role-preview switcher are fully implemented in code but hidden from the UI
 * until the backend is connected. Set to `true` (or VITE_SHOW_SYSTEM_MODULES=true
 * in .env) to expose them again.
 */
export const SHOW_SYSTEM_MODULES = import.meta.env.VITE_SHOW_SYSTEM_MODULES === 'true';
