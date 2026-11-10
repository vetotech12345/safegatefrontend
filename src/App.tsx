import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import { Layout } from './components/Layout';
import { Spinner } from './components/ui';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { ResidentsPage } from './pages/ResidentsPage';
import { FlatsPage } from './pages/FlatsPage';
import { GuardsPage } from './pages/GuardsPage';
import { VisitorsPage } from './pages/VisitorsPage';
import { DeliveriesPage } from './pages/DeliveriesPage';
import { StaffPage } from './pages/StaffPage';
import { ComplaintsPage } from './pages/ComplaintsPage';
import { NoticesPage } from './pages/NoticesPage';
import { ReportsPage } from './pages/ReportsPage';
import { AuditPage } from './pages/AuditPage';

export function App() {
  const { user, loading } = useAuth();
  if (loading) return <div className="fullscreen"><Spinner label="Signing you in…" /></div>;
  if (!user) return <Routes><Route path="*" element={<LoginPage />} /></Routes>;
  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route element={<Layout />}>
        <Route index element={<DashboardPage />} />
        <Route path="residents" element={<ResidentsPage />} />
        <Route path="flats" element={<FlatsPage />} />
        <Route path="guards" element={<GuardsPage />} />
        <Route path="visitors" element={<VisitorsPage />} />
        <Route path="deliveries" element={<DeliveriesPage />} />
        <Route path="staff" element={<StaffPage />} />
        <Route path="complaints" element={<ComplaintsPage />} />
        <Route path="notices" element={<NoticesPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="audit" element={<AuditPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
