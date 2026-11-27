import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { http, USE_MOCK } from '../api/client';
import { useParkingQuery } from '../api/parkingApi';
import type { AdminDashboard, ParkingOverview } from '../api/types';
import { can, type Capability } from '../utils/permissions';
import { Icon, type IconName } from './icons';

const NAV: { to: string; label: string; icon: IconName; capability?: Capability; badge?: (d: AdminDashboard) => number }[] = [
  { to: '/', label: 'Dashboard', icon: 'dashboard' },
  { to: '/sos', label: 'SOS alerts', icon: 'alert', capability: 'sos.view' },
  { to: '/residents', label: 'Residents', icon: 'users', badge: (d) => d.pendingResidentRequests },
  { to: '/flats', label: 'Towers & flats', icon: 'building' },
  { to: '/guards', label: 'Guards & gates', icon: 'shield' },
  { to: '/visitors', label: 'Visitors', icon: 'userCheck' },
  { to: '/deliveries', label: 'Deliveries', icon: 'package' },
  { to: '/passes', label: 'Gate & kid passes', icon: 'door', capability: 'passes.view' },
  { to: '/staff', label: 'Domestic staff', icon: 'broom' },
  { to: '/complaints', label: 'Complaints', icon: 'message', badge: (d) => d.openComplaints },
  { to: '/notices', label: 'Notices', icon: 'megaphone' },
  { to: '/polls-events', label: 'Polls & events', icon: 'clipboard', capability: 'community.view' },
  { to: '/amenities', label: 'Amenities', icon: 'building', capability: 'amenities.view' },
  { to: '/billing', label: 'Maintenance billing', icon: 'receipt', capability: 'billing.view' },
  { to: '/reports', label: 'Reports', icon: 'chart' },
  { to: '/audit', label: 'Audit log', icon: 'history' },
];

// Vehicle & parking: a collapsible group so the existing navigation stays as it was.
const PARKING_NAV: { to: string; label: string; icon: IconName; end?: boolean; badge?: (o: ParkingOverview) => number }[] = [
  { to: '/parking', label: 'Parking overview', icon: 'parking', end: true },
  { to: '/vehicles', label: 'Vehicles', icon: 'car', end: true },
  { to: '/vehicles/approvals', label: 'Vehicle approvals', icon: 'clipboard', badge: (o) => o.pendingVehicles },
  { to: '/parking/areas', label: 'Parking areas', icon: 'layers' },
  { to: '/parking/slots', label: 'Parking slots', icon: 'grid' },
  { to: '/parking/allocations', label: 'Slot allocations', icon: 'key' },
  { to: '/parking/visitors', label: 'Visitor parking', icon: 'userCheck' },
  { to: '/parking/paid', label: 'Paid parking', icon: 'wallet' },
  { to: '/parking/rates', label: 'Parking rates', icon: 'tag' },
  { to: '/parking/payments', label: 'Payments & receipts', icon: 'receipt' },
  { to: '/parking/movements', label: 'Vehicle movements', icon: 'activity' },
  { to: '/parking/reports', label: 'Parking reports', icon: 'chart' },
];
const PARKING_OPEN_KEY = 'safegate.nav.parking';
const isParkingPath = (p: string) => p === '/parking' || p.startsWith('/parking/') || p === '/vehicles' || p.startsWith('/vehicles/');

function useTheme() {
  const [theme, setTheme] = useState<string | null>(() => { try { return localStorage.getItem('safegate.theme'); } catch { return null; } });
  useEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
    try { if (theme) localStorage.setItem('safegate.theme', theme); } catch { /* ignore */ }
  }, [theme]);
  const dark = theme ? theme === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  return { dark, toggle: () => setTheme(dark ? 'light' : 'dark') };
}

export function Layout() {
  const { user, societies, societyId, setSocietyId, logout } = useAuth();
  const location = useLocation();
  // The mobile nav is open only on the page it was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === location.pathname;
  const setOpen = (next: boolean) => setOpenOn(next ? location.pathname : null);
  const { dark, toggle } = useTheme();
  const dash = useQuery({ queryKey: ['dashboard'], queryFn: () => http.get<AdminDashboard>('/admin/dashboard'), refetchInterval: 60_000 });
  const parking = useParkingQuery<ParkingOverview>(['reports', 'overview'], '/parking/reports/overview', undefined, { refetchInterval: 60_000 });
  const inParking = isParkingPath(location.pathname);
  const [parkingOpen, setParkingOpen] = useState(() => {
    try { return inParking || localStorage.getItem(PARKING_OPEN_KEY) === 'open'; } catch { return inParking; }
  });
  const toggleParking = () => {
    const next = !parkingOpen;
    setParkingOpen(next);
    try { localStorage.setItem(PARKING_OPEN_KEY, next ? 'open' : 'closed'); } catch { /* ignore */ }
  };
  // Entering a parking screen expands the group (adjusting state during render, not in an effect).
  const [wasInParking, setWasInParking] = useState(inParking);
  if (inParking !== wasInParking) {
    setWasInParking(inParking);
    if (inParking) setParkingOpen(true);
  }
  const society = societies.find((s) => s.societyId === societyId);
  const parkingBadge = parking.data ? PARKING_NAV.reduce((n, item) => n + (item.badge ? item.badge(parking.data) : 0), 0) : 0;

  return (
    <div className={`shell ${open ? 'nav-open' : ''}`}>
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Icon name="shield" size={18} /></div>
          <div>
            <div className="brand-name">SafeGate</div>
            <div className="brand-sub">Society admin</div>
          </div>
        </div>
        {societies.length > 1 ? (
          <select className="input society-select" value={societyId ?? ''} onChange={(e) => setSocietyId(e.target.value)} aria-label="Society">
            {societies.map((s) => <option key={s.societyId} value={s.societyId}>{s.societyName}</option>)}
          </select>
        ) : (
          <div className="society-name"><Icon name="pin" size={14} />{society?.societyName ?? 'No society'}</div>
        )}
        <nav className="nav">
          {NAV.filter((n) => !n.capability || can(user, n.capability)).map((n) => {
            const count = dash.data && n.badge ? n.badge(dash.data) : 0;
            return (
              <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>
                <Icon name={n.icon} size={18} />
                <span>{n.label}</span>
                {count > 0 && <span className="nav-badge">{count}</span>}
              </NavLink>
            );
          })}
          <button type="button" className={`nav-group ${inParking ? 'current' : ''}`} aria-expanded={parkingOpen} aria-controls="nav-parking" onClick={toggleParking}>
            <Icon name="car" size={18} />
            <span>Vehicle &amp; parking</span>
            {!parkingOpen && parkingBadge > 0 && <span className="nav-badge">{parkingBadge}</span>}
            <span className={`nav-chevron ${parkingOpen ? 'open' : ''}`}><Icon name="chevronDown" size={16} /></span>
          </button>
          {parkingOpen && (
            <div id="nav-parking" className="nav-sub">
              {PARKING_NAV.map((n) => {
                const count = parking.data && n.badge ? n.badge(parking.data) : 0;
                return (
                  <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? 'active' : '')}>
                    <Icon name={n.icon} size={16} />
                    <span>{n.label}</span>
                    {count > 0 && <span className="nav-badge">{count}</span>}
                  </NavLink>
                );
              })}
            </div>
          )}
        </nav>
        <div className="sidebar-footer">
          <div className="avatar">{(user?.name ?? '?').split(' ').map((p) => p[0]).slice(0, 2).join('')}</div>
          <div className="user-meta">
            <div className="user-name">{user?.name ?? user?.mobile}</div>
            <div className="muted small">{user?.role === 'SUPER_ADMIN' ? 'Platform admin' : 'Society admin'}</div>
          </div>
          <button className="icon-btn" onClick={toggle} aria-label="Toggle dark mode" title="Toggle theme"><Icon name={dark ? 'sun' : 'moon'} size={16} /></button>
          <button className="icon-btn" onClick={logout} aria-label="Sign out" title="Sign out"><Icon name="logout" size={16} /></button>
        </div>
      </aside>
      <div className="scrim" onClick={() => setOpen(false)} />
      <div className="main">
        <header className="topbar">
          <button className="icon-btn" onClick={() => setOpen(true)} aria-label="Open menu"><Icon name="menu" /></button>
          <span className="brand-name">SafeGate</span>
        </header>
        {USE_MOCK && <div className="demo-banner">Demo mode — sample data stored in your browser. Changes reset on reload.</div>}
        <main className="content"><Outlet /></main>
      </div>
    </div>
  );
}
