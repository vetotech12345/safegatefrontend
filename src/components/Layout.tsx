import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { http, USE_MOCK } from '../api/client';
import type { AdminDashboard } from '../api/types';
import { Icon, type IconName } from './icons';

const NAV: { to: string; label: string; icon: IconName; badge?: (d: AdminDashboard) => number }[] = [
  { to: '/', label: 'Dashboard', icon: 'dashboard' },
  { to: '/residents', label: 'Residents', icon: 'users', badge: (d) => d.pendingResidentRequests },
  { to: '/flats', label: 'Towers & flats', icon: 'building' },
  { to: '/guards', label: 'Guards & gates', icon: 'shield' },
  { to: '/visitors', label: 'Visitors', icon: 'userCheck' },
  { to: '/deliveries', label: 'Deliveries', icon: 'package' },
  { to: '/staff', label: 'Domestic staff', icon: 'broom' },
  { to: '/complaints', label: 'Complaints', icon: 'message', badge: (d) => d.openComplaints },
  { to: '/notices', label: 'Notices', icon: 'megaphone' },
  { to: '/reports', label: 'Reports', icon: 'chart' },
  { to: '/audit', label: 'Audit log', icon: 'history' },
];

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
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const { dark, toggle } = useTheme();
  const dash = useQuery({ queryKey: ['dashboard'], queryFn: () => http.get<AdminDashboard>('/admin/dashboard'), refetchInterval: 60_000 });
  useEffect(() => setOpen(false), [location.pathname]);
  const society = societies.find((s) => s.societyId === societyId);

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
          {NAV.map((n) => {
            const count = dash.data && n.badge ? n.badge(dash.data) : 0;
            return (
              <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>
                <Icon name={n.icon} size={18} />
                <span>{n.label}</span>
                {count > 0 && <span className="nav-badge">{count}</span>}
              </NavLink>
            );
          })}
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
