import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FiArrowUpRight, FiSearch } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { visibleMenu } from '../../config/menu';
import CheckInCard from '../../components/attendance/Attendance';
import '../../styles/home-hub.css';

const greet = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

export default function Home() {
  const { user, has } = useAuth();
  const [q, setQ] = useState('');

  // same data as before (permission-filtered menu), only grouped by section for display
  const groups = useMemo(() => {
    const out = [];
    let cur = { title: 'General', items: [] };
    visibleMenu(has).forEach((it) => {
      if (it.section) {
        if (cur.items.length) out.push(cur);
        cur = { title: it.section, items: [] };
      } else if (it.to && it.to !== '/app') {
        cur.items.push(it);
      }
    });
    if (cur.items.length) out.push(cur);
    return out;
  }, [has]);

  const s = q.trim().toLowerCase();
  const shown = groups
    .map((g) => ({ ...g, items: s ? g.items.filter((i) => i.label.toLowerCase().includes(s)) : g.items }))
    .filter((g) => g.items.length);
  const total = groups.reduce((a, g) => a + g.items.length, 0);
  const first = String(user.fullName || '').split(' ')[0];
  let n = 0;

  return (
    <div className="hub">
      <motion.section className="hub-hero" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
        <div className="hub-orb" />
        <small className="hub-date">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</small>
        <h1>{greet()}, <span className="hub-glow">{first || user.fullName}</span></h1>
        <p className="hub-sub">FAF Sanitary Manufacturing PLC · {total} tools available to you</p>
        <div className="hub-roles">
          {(user.roles || []).map((r) => <span key={r} className="hub-pill">{r}</span>)}
        </div>
        <label className="hub-find">
          <FiSearch />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a tool..." aria-label="Find a tool" />
        </label>
      </motion.section>

      <CheckInCard />

      {user.type === 'DISTRIBUTOR' && (
        <div className="hub-note">
          <h2>Distributor Portal</h2>
          <p>Use the Distributor Portal menu on the left: place orders, track deliveries, see invoices and send requests.</p>
        </div>
      )}

      {shown.map((g) => (
        <section key={g.title} className="hub-group">
          <div className="hub-gh"><h2>{g.title}</h2><span>{g.items.length}</span></div>
          <div className="hub-grid">
            {g.items.map((it) => {
              const i = n++;
              return (
                <motion.div key={it.to} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + Math.min(i, 24) * 0.03, duration: 0.4 }}>
                  <Link className="hub-tile" to={it.to}>
                    <span className="hub-ico"><it.icon /></span>
                    <span className="hub-name">{it.label}</span>
                    <FiArrowUpRight className="hub-go" />
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </section>
      ))}
      {!shown.length && <div className="hub-empty">Nothing matches "{q}".</div>}
    </div>
  );
}