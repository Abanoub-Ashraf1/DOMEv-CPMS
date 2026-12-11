import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from '../components/Layout/Layout.jsx';
import Dashboard from '../pages/Dashboard/Dashboard.jsx';
import ChargersList from '../pages/ChargersList/ChargersList.jsx';
import ChargerDetail from '../pages/ChargerDetail/ChargerDetail.jsx';
import Transactions from '../pages/Transactions/Transactions.jsx';
import Sites from '../pages/Sites/Sites.jsx';
import UsersRfid from '../pages/UsersRfid/UsersRfid.jsx';
import Tariffs from '../pages/Tariffs/Tariffs.jsx';
import Diagnostics from '../pages/Diagnostics/Diagnostics.jsx';
import LoadBalancing from '../pages/LoadBalancing/LoadBalancing.jsx';
import Reports from '../pages/Reports/Reports.jsx';
import AccessControl from '../pages/AccessControl/AccessControl.jsx';
import Integrations from '../pages/Integrations/Integrations.jsx';
import { SHOW_SYSTEM_MODULES } from './features.js';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="chargers" element={<ChargersList />} />
        <Route path="chargers/:id" element={<ChargerDetail />} />
        <Route path="sites" element={<Sites />} />
        <Route path="transactions" element={<Transactions />} />
        <Route path="diagnostics" element={<Diagnostics />} />
        <Route path="users" element={<UsersRfid />} />
        <Route path="tariffs" element={<Tariffs />} />
        <Route path="load-balancing" element={<LoadBalancing />} />
        <Route path="reports" element={<Reports />} />
        {SHOW_SYSTEM_MODULES && <Route path="access" element={<AccessControl />} />}
        {SHOW_SYSTEM_MODULES && <Route path="integrations" element={<Integrations />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
