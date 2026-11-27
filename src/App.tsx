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
import { ParkingDashboardPage } from './pages/ParkingDashboardPage';
import { VehiclesPage } from './pages/VehiclesPage';
import { VehicleApprovalsPage } from './pages/VehicleApprovalsPage';
import { ParkingAreasPage } from './pages/ParkingAreasPage';
import { ParkingSlotsPage } from './pages/ParkingSlotsPage';
import { ParkingAllocationsPage } from './pages/ParkingAllocationsPage';
import { VisitorParkingPage } from './pages/VisitorParkingPage';
import { PaidParkingPage } from './pages/PaidParkingPage';
import { ParkingRatesPage } from './pages/ParkingRatesPage';
import { ParkingPaymentsPage } from './pages/ParkingPaymentsPage';
import { ParkingReportsPage } from './pages/ParkingReportsPage';
import { VehicleMovementsPage } from './pages/VehicleMovementsPage';
import { SosPage } from './pages/SosPage';
import { CommunityPage } from './pages/CommunityPage';
import { PassesPage } from './pages/PassesPage';
import { AmenitiesPage } from './pages/AmenitiesPage';
import { BillingPage } from './pages/BillingPage';
import { RequireCapability } from './components/RequireCapability';

export function App() {
  const { user, loading } = useAuth();
  if (loading) return <div className="fullscreen"><Spinner label="Signing you in…" /></div>;
  if (!user) return <Routes><Route path="*" element={<LoginPage />} /></Routes>;
  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route element={<Layout />}>
        <Route index element={<DashboardPage />} />
        <Route path="sos" element={<RequireCapability capability="sos.view"><SosPage /></RequireCapability>} />
        <Route path="residents" element={<ResidentsPage />} />
        <Route path="flats" element={<FlatsPage />} />
        <Route path="guards" element={<GuardsPage />} />
        <Route path="visitors" element={<VisitorsPage />} />
        <Route path="deliveries" element={<DeliveriesPage />} />
        <Route path="passes" element={<RequireCapability capability="passes.view"><PassesPage /></RequireCapability>} />
        <Route path="staff" element={<StaffPage />} />
        <Route path="complaints" element={<ComplaintsPage />} />
        <Route path="notices" element={<NoticesPage />} />
        <Route path="billing" element={<RequireCapability capability="billing.view"><BillingPage /></RequireCapability>} />
        <Route path="amenities" element={<RequireCapability capability="amenities.view"><AmenitiesPage /></RequireCapability>} />
        <Route path="polls-events" element={<RequireCapability capability="community.view"><CommunityPage /></RequireCapability>} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="audit" element={<AuditPage />} />
        {/* Vehicle & parking */}
        <Route path="parking" element={<ParkingDashboardPage />} />
        <Route path="vehicles" element={<VehiclesPage />} />
        <Route path="vehicles/approvals" element={<VehicleApprovalsPage />} />
        <Route path="parking/areas" element={<ParkingAreasPage />} />
        <Route path="parking/slots" element={<ParkingSlotsPage />} />
        <Route path="parking/allocations" element={<ParkingAllocationsPage />} />
        <Route path="parking/visitors" element={<VisitorParkingPage />} />
        <Route path="parking/paid" element={<PaidParkingPage />} />
        <Route path="parking/rates" element={<ParkingRatesPage />} />
        <Route path="parking/payments" element={<ParkingPaymentsPage />} />
        <Route path="parking/reports" element={<ParkingReportsPage />} />
        <Route path="parking/movements" element={<VehicleMovementsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
