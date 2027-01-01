import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  FiGrid, FiCreditCard, FiList, FiBriefcase, FiUsers, FiShoppingBag, FiPackage, FiFileText, FiMessageSquare, FiUser, FiMenu, FiBell, FiLogOut,
  FiChevronsLeft, FiChevronsRight,
} from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import useOpenNotification from '../../hooks/useOpenNotification';
import '../../styles/dashboard-shell.css';
import '../../styles/admin-light.css';

const LINKS = [
  { to: '/app/portal', label: 'Dashboard', icon: FiGrid, end: true },
  { to: '/app/portal/catalog', label: 'Order products', icon: FiShoppingBag },
  { to: '/app/portal/orders', label: 'My orders', icon: FiPackage },
  { to: '/app/portal/invoices', label: 'Invoices', icon: FiFileText },
  { to: '/app/portal/requests', label: 'Requests', icon: FiMessageSquare },
  { to: '/app/portal/payment-history', label: 'Payments', icon: FiCreditCard },
  { to: '/app/portal/account-statement', label: 'Statement', icon: FiList },
  { to: '/app/portal/materials', label: 'Materials', icon: FiFileText },
  { to: '/app/portal/company', label: 'Company', icon: FiBriefcase },
  { to: '/app/portal/team', label: 'Team', icon: FiUsers },
  { to: '/app/portal/profile', label: 'My profile', icon: FiUser },
];

export default function PortalLayout() {
  const { user, logout } = useAuth();
  const loc = useLocation();
  const openNotification = useOpenNotification();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(localStorage.getItem('faf_side') === '1');
  const [bell, setBell] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [notifs, setNotifs] = useState([]);
  const [unread, setUnread] = useState(0);
  const topRef = useRef(null);

  useEffect(() => { document.documentElement.dataset.theme = 'light'; }, []);
  useEffect(() => { localStorage.setItem('faf_side', collapsed ? '1' : '0'); }, [collapsed]);
  useEffect(() => { setOpen(false); }, [loc.pathname]);

  const loadNotifs = useCallback(() => {
    api.get('/notifications')
      .then((r) => { setNotifs((r.data.data || []).slice(0, 8)); setUnread((r.data.meta && r.data.meta.unread) || 0); })
      .catch(() => {});
  }, []);
  useEffect(() => {
    loadNotifs();
    const t = setInterval(loadNotifs, 60000);
    return () => clearInterval(t);
  }, [loadNotifs]);

  useEffect(() => {
    const h = (e) => { if (topRef.current && !topRef.current.contains(e.target)) { setBell(false); setUserMenu(false); } };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const markAll = async () => { try { await api.post('/notifications/read-all'); } catch (e) { /* ignore */ } loadNotifs(); };

  if (!user || user.type !== 'DISTRIBUTOR') return <Navigate to="/app" replace />;
  const initial = String(user.fullName || '?').trim().charAt(0).toUpperCase();

  return (
    <div className="dx-root">
      <div className={`dx-backdrop ${open ? 'open' : ''}`} onClick={() => setOpen(false)} />
      <aside className={`dx-side ${collapsed ? 'collapsed' : ''} ${open ? 'open' : ''}`}>
        <div className="dx-brand">
          <div className="dx-orb">FAF</div>
          <span className="dx-name">FAF <b>Portal</b></span>
        </div>
        <nav className="dx-nav" aria-label="Portal">
          {LINKS.map((it) => (
            <NavLink key={it.to} to={it.to} end={it.end} title={collapsed ? it.label : undefined}
              className={({ isActive }) => `dx-link ${isActive ? 'active' : ''}`}>
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="px-active" className="dx-active" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}
                  <it.icon /><span>{it.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <button className="dx-collapse" onClick={() => setCollapsed(!collapsed)}>
          {collapsed ? <FiChevronsRight /> : <FiChevronsLeft />}<span>Collapse</span>
        </button>
      </aside>

      <div className="dx-main">
        <header className="dx-top" ref={topRef}>
          <button className="dx-iconbtn dx-menu-btn" onClick={() => setOpen(true)} aria-label="Open menu"><FiMenu /></button>
          <div className="dx-top-right">
            <button type="button" className="dx-iconbtn" onClick={() => window.print()} title="Save this page as PDF" aria-label="Save this page as PDF">PDF</button>
            <div style={{ position: 'relative' }}>
              <button className="dx-iconbtn" aria-label="Notifications" onClick={() => { setBell(!bell); setUserMenu(false); }}>
                <FiBell />
                {unread > 0 && <span className="dx-dot">{unread > 9 ? '9+' : unread}</span>}
              </button>
              {bell && (
                <motion.div className="dx-drop right" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>
                  <div className="dx-dhead">Notifications</div>
                  {notifs.length === 0 && <div className="dx-empty">You are all caught up</div>}
                  {notifs.map((n, i) => <button type="button" key={n.id || i} className="dx-row" onClick={() => { setBell(false); openNotification(n); setTimeout(loadNotifs, 800); }}>{n.title || 'Notification'}</button>)}
                  {unread > 0 && <button className="dx-row" onClick={markAll}>Mark all as read</button>}
                </motion.div>
              )}
            </div>
            <div style={{ position: 'relative' }}>
              <button className="dx-user" onClick={() => { setUserMenu(!userMenu); setBell(false); }}>
                <div className="dx-avatar">{initial}</div>
                <div className="dx-uinfo">
                  <div className="dx-uname">{user.fullName}</div>
                  <div className="dx-urole">Distributor</div>
                </div>
              </button>
              {userMenu && (
                <motion.div className="dx-drop right" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>
                  <button className="dx-row" onClick={logout}><FiLogOut /> Logout</button>
                </motion.div>
              )}
            </div>
          </div>
        </header>
        <main className="dx-content">
          <motion.div key={loc.pathname} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: 'easeOut' }}>
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  );
}