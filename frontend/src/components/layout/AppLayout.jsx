import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  FiMenu, FiLogOut, FiExternalLink, FiSearch, FiBell, FiChevronsLeft, FiChevronsRight, FiUser, FiChevronDown, FiStar,
} from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import { visibleMenu } from '../../config/menu';
import useOpenNotification from '../../hooks/useOpenNotification';
import '../../styles/dashboard-shell.css';
import '../../styles/admin-light.css';

const load = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; } };
const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } };
const onPage = (path, it) => (it.end ? path === it.to : path === it.to || path.startsWith(`${it.to}/`));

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
  const openNotification = useOpenNotification();
  const pick = (n) => {
    setBellOpen(false);
    setNotifs((l) => l.map((x) => (x.id === n.id ? { ...x, readAt: x.readAt || new Date().toISOString() } : x)));
    openNotification(n);
  };

  // modules with their tools, plus per-user favorites and recently used (kept in this browser)
  const groups = [];
  menu.forEach((it) => {
    if (it.section) groups.push({ title: it.section, items: [] });
    else groups[groups.length - 1].items.push(it);
  });
  const tools = groups.flatMap((g) => g.items.map((it) => ({ ...it, group: g.title })));
  const byPath = (list) => list.map((to) => tools.find((t) => t.to === to)).filter(Boolean);
  const key = (name) => `faf_${name}_${(user && (user.id || user.email)) || ''}`;
  const [favs, setFavs] = useState(() => load(key('fav'), []));
  const [recent, setRecent] = useState(() => load(key('recent'), []));
  const [openGroups, setOpenGroups] = useState(() => load(key('groups'), { Dashboard: true }));
  const current = tools.find((t) => onPage(location.pathname, t));

  useEffect(() => {
    if (!current) return;
    setOpenGroups((o) => (o[current.group] ? o : { ...o, [current.group]: true }));
    if (current.to !== '/app') setRecent((r) => [current.to, ...r.filter((x) => x !== current.to)].slice(0, 4));
  }, [current && current.to]);
  useEffect(() => { save(key('fav'), favs); }, [favs]);
  useEffect(() => { save(key('recent'), recent); }, [recent]);
  useEffect(() => { save(key('groups'), openGroups); }, [openGroups]);
  const toggleFav = (to) => setFavs((l) => (l.includes(to) ? l.filter((x) => x !== to) : [...l, to]));

  const link = (it, prefix = '') => (
    <div key={prefix + it.to} className="dx-item">
      <NavLink to={it.to} end={it.end} title={collapsed ? it.label : undefined}
        className={({ isActive }) => `dx-link ${isActive ? 'active' : ''}`}>
        {({ isActive }) => (
          <>
            {isActive && !prefix && (
              <motion.span layoutId="dx-active" className="dx-active" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />
            )}
            <it.icon />
            <span>{it.label}</span>
          </>
        )}
      </NavLink>
      <button type="button" className={`dx-fav ${favs.includes(it.to) ? 'on' : ''}`} onClick={() => toggleFav(it.to)}
        aria-pressed={favs.includes(it.to)} aria-label={`Favorite ${it.label}`} title="Favorite"><FiStar /></button>
    </div>
  );

  // dark theme for the whole admin area
  useEffect(() => { document.documentElement.dataset.theme = 'light'; }, []);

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
    return tools.filter((it) => `${it.label} ${it.group}`.toLowerCase().includes(s)).slice(0, 12);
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
          {!collapsed && byPath(favs).length > 0 && (
            <><div className="dx-section">Favorites</div>{byPath(favs).map((it) => link(it, 'fav'))}</>
          )}
          {!collapsed && byPath(recent).length > 0 && (
            <><div className="dx-section">Recently used</div>{byPath(recent).map((it) => link(it, 'recent'))}</>
          )}
          {groups.map((g) => (
            <div key={g.title}>
              <button type="button" className={`dx-section dx-group ${openGroups[g.title] ? 'open' : ''}`}
                aria-expanded={!!openGroups[g.title]} onClick={() => setOpenGroups((o) => ({ ...o, [g.title]: !o[g.title] }))}>
                {g.title}<FiChevronDown />
              </button>
              {(collapsed || openGroups[g.title]) && g.items.map((it) => link(it))}
            </div>
          ))}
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
              placeholder="Search tools..."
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
                    <r.icon /> {r.label} <small style={{ opacity: 0.6 }}>{r.group}</small>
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
                    <button type="button" key={n.id || i} className="dx-row" onClick={() => pick(n)}>
                      <span style={{ fontWeight: n.readAt ? 400 : 700 }}>{n.title || n.message || 'Notification'}
                        {n.body && <small style={{ display: 'block', fontWeight: 400, opacity: 0.65 }}>{n.body}</small>}</span>
                    </button>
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