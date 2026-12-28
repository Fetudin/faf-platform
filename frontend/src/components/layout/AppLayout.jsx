import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  FiMenu, FiLogOut, FiExternalLink, FiSearch, FiBell, FiChevronsLeft, FiChevronsRight, FiUser,
} from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import { visibleMenu } from '../../config/menu';
import '../../styles/dashboard-shell.css';

export default function AppLayout() {
  const { user, has, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(localStorage.getItem('faf_side') === '1');
  const [q, setQ] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [notifs, setNotifs] = useState([]);
  const topRef = useRef(null);
  const searchRef = useRef(null);

  const menu = visibleMenu(has);

  // dark theme for the whole admin area
  useEffect(() => { document.documentElement.dataset.theme = 'dark'; }, []);

  useEffect(() => { localStorage.setItem('faf_side', collapsed ? '1' : '0'); }, [collapsed]);
  useEffect(() => { setOpen(false); setSearchOpen(false); }, [location.pathname]);

  // notifications (defensive: works even if the response shape differs)
  useEffect(() => {
    let off = false;
    api.get('/notifications')
      .then((r) => {
        const d = r.data && r.data.data;
        const list = Array.isArray(d) ? d : (d && (d.items || d.rows)) || [];
        if (!off) setNotifs(list.slice(0, 8));
      })
      .catch(() => {});
    return () => { off = true; };
  }, []);
  const unread = notifs.filter((n) => !n.readAt && !n.isRead && !n.read).length;

  // close dropdowns on outside click
  useEffect(() => {
    const h = (e) => {
      if (topRef.current && !topRef.current.contains(e.target)) {
        setSearchOpen(false); setBellOpen(false); setUserOpen(false);
      }
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  // Ctrl+K focuses search
  useEffect(() => {
    const h = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current && searchRef.current.focus();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return menu.filter((it) => !it.section && it.label.toLowerCase().includes(s)).slice(0, 7);
  }, [q, menu]);

  const initial = ((user && user.fullName) || '?').trim().charAt(0).toUpperCase();

  return (
    <div className="dx-root">
      <div className={`dx-backdrop ${open ? 'open' : ''}`} onClick={() => setOpen(false)} />

      <aside className={`dx-side ${collapsed ? 'collapsed' : ''} ${open ? 'open' : ''}`}>
        <div className="dx-brand">
          <div className="dx-orb">FAF</div>
          <span className="dx-name">FAF <b>Platform</b></span>
        </div>

        <nav className="dx-nav" aria-label="Main">
          {menu.map((it, i) =>
            it.section ? (
              <div key={`s${i}`} className="dx-section">{it.section}</div>
            ) : (
              <NavLink
                key={it.to}
                to={it.to}
                end={it.end}
                title={collapsed ? it.label : undefined}
                className={({ isActive }) => `dx-link ${isActive ? 'active' : ''}`}
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span layoutId="dx-active" className="dx-active"
                        transition={{ type: 'spring', stiffness: 380, damping: 32 }} />
                    )}
                    <it.icon />
                    <span>{it.label}</span>
                  </>
                )}
              </NavLink>
            )
          )}
        </nav>

        <button className="dx-collapse" onClick={() => setCollapsed(!collapsed)}>
          {collapsed ? <FiChevronsRight /> : <FiChevronsLeft />}<span>Collapse</span>
        </button>
      </aside>

      <div className="dx-main">
        <header className="dx-top" ref={topRef}>
          <button className="dx-iconbtn dx-menu-btn" onClick={() => setOpen(true)} aria-label="Open menu"><FiMenu /></button>

          <button type="button" className="dx-iconbtn" onClick={() => window.print()} title="Save this page as PDF" aria-label="Save this page as PDF">PDF</button>

          <div className="dx-search">
            <FiSearch className="dx-si" />
            <input
              ref={searchRef}
              value={q}
              placeholder="Jump to a page..."
              onChange={(e) => { setQ(e.target.value); setSearchOpen(true); }}
              onFocus={() => setSearchOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && results[0]) { navigate(results[0].to); setQ(''); setSearchOpen(false); }
                if (e.key === 'Escape') setSearchOpen(false);
              }}
            />
            <span className="dx-kbd">Ctrl K</span>
            {searchOpen && q.trim() && (
              <motion.div className="dx-drop" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>
                {results.length === 0 && <div className="dx-empty">No page found</div>}
                {results.map((r) => (
                  <a key={r.to} href={r.to} onClick={(e) => { e.preventDefault(); navigate(r.to); setQ(''); setSearchOpen(false); }}>
                    <r.icon /> {r.label}
                  </a>
                ))}
              </motion.div>
            )}
          </div>

          <div className="dx-top-right">
            <a href="/" target="_blank" rel="noreferrer" className="dx-iconbtn dx-viewsite" title="View website"
              style={{ textDecoration: 'none' }}><FiExternalLink /></a>

            <div style={{ position: 'relative' }}>
              <button className="dx-iconbtn" aria-label="Notifications"
                onClick={() => { setBellOpen(!bellOpen); setUserOpen(false); }}>
                <FiBell />
                {unread > 0 && <span className="dx-dot">{unread > 9 ? '9+' : unread}</span>}
              </button>
              {bellOpen && (
                <motion.div className="dx-drop right" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>
                  <div className="dx-dhead">Notifications</div>
                  {notifs.length === 0 && <div className="dx-empty">You are all caught up</div>}
                  {notifs.map((n, i) => (
                    <div key={n.id || i} className="dx-empty" style={{ color: '#e6edf7' }}>
                      {n.title || n.message || 'Notification'}
                    </div>
                  ))}
                </motion.div>
              )}
            </div>

            <div style={{ position: 'relative' }}>
              <button className="dx-user" onClick={() => { setUserOpen(!userOpen); setBellOpen(false); }}>
                <div className="dx-avatar">{initial}</div>
                <div className="dx-uinfo">
                  <div className="dx-uname">{user && user.fullName}</div>
                  <div className="dx-urole">{user && user.isSuperAdmin ? 'Super Admin' : 'Staff'}</div>
                </div>
              </button>
              {userOpen && (
                <motion.div className="dx-drop right" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>
                  <a href="/app/profile" onClick={(e) => { e.preventDefault(); navigate('/app/profile'); setUserOpen(false); }}>
                    <FiUser /> My profile
                  </a>
                  <button className="dx-row" onClick={logout}><FiLogOut /> Logout</button>
                </motion.div>
              )}
            </div>
          </div>
        </header>

        <main className="dx-content">
          <motion.div key={location.pathname}
            initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: 'easeOut' }}>
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  );
}