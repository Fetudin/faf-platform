import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TrendingUp, ShoppingCart, Wallet, Activity } from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar,
} from 'recharts';
import api, { errMsg } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import GlassCard from '../../components/fx/GlassCard';
import StatCard from '../../components/fx/StatCard';
import { etb, fd, Pill } from '../../components/portal/ui';
import '../../styles/dashboard-theme.css';
import '../../styles/portal.css';

const tip = {
  contentStyle: { background: 'rgba(5,8,22,.92)', border: '1px solid rgba(96,165,250,.3)', borderRadius: 12, color: '#e6edf7' },
  labelStyle: { color: '#8b9bb8' },
};

export default function PortalDashboard() {
  const { user } = useAuth();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    api.get('/portal/summary').then((r) => setD(r.data.data)).catch((e) => setErr(errMsg(e)));
  }, []);

  if (err) return <div className="card"><p>{err}</p></div>;
  if (!d) return <div className="px"><p className="muted">Loading...</p></div>;
  const k = d.kpis;
  const first = String(user.fullName || '').split(' ')[0];
  const used = k.creditLimit > 0 ? Math.min(100, (k.outstanding / k.creditLimit) * 100) : 0;

  return (
    <div className="px">
      <motion.div className="px-head" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="fx-title">Welcome, <span className="fx-glow">{first}</span></h1>
          <div className="fx-sub">{d.distributor.name} &middot; {d.distributor.code}{d.distributor.tier ? ` · ${d.distributor.tier} tier` : ''}</div>
        </div>
        <Link to="/app/portal/catalog" className="btn btn-primary">Place a new order</Link>
      </motion.div>

      <div className="fx-grid">
        <StatCard icon={TrendingUp} label="Purchases this month" value={k.monthPurchases} prefix="ETB " delay={0.02} />
        <StatCard icon={ShoppingCart} label="Open orders" value={k.openOrders} delay={0.08} />
        <StatCard icon={Wallet} label="Outstanding balance" value={k.outstanding} prefix="ETB " delay={0.14} />
        <StatCard icon={Activity} label="Purchases this year" value={k.yearPurchases} prefix="ETB " delay={0.2} />

        <GlassCard className="c8" tilt={false} delay={0.25}>
          <div className="fx-label">Purchases, last 6 months (ETB thousands)</div>
          <div style={{ height: 240, marginTop: 10 }}>
            <ResponsiveContainer>
              <AreaChart data={d.trend}>
                <defs>
                  <linearGradient id="pxg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.55} />
                    <stop offset="100%" stopColor="#22d3ee" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(148,163,184,.12)" vertical={false} />
                <XAxis dataKey="m" stroke="#8b9bb8" tickLine={false} axisLine={false} />
                <YAxis stroke="#8b9bb8" tickLine={false} axisLine={false} />
                <Tooltip {...tip} />
                <Area type="monotone" dataKey="purchases" stroke="#22d3ee" strokeWidth={2.5} fill="url(#pxg)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        <GlassCard className="c4 px-credit" tilt={false} delay={0.3}>
          <div className="fx-label">Credit</div>
          {k.creditLimit > 0 ? (
            <>
              <div className="px-big">{etb(k.creditAvailable)}</div>
              <div className="bar"><i style={{ width: used + '%' }} /></div>
              <small className="muted">{etb(k.outstanding)} used of {etb(k.creditLimit)} limit</small>
            </>
          ) : (
            <>
              <div className="px-big">No limit</div>
              <small className="muted">No credit limit is set on your account.</small>
            </>
          )}
          {k.overdueCount > 0 && (
            <p style={{ color: '#f87171', marginBottom: 0 }}>{k.overdueCount} overdue invoice{k.overdueCount > 1 ? 's' : ''}: {etb(k.overdue)}</p>
          )}
          {k.openRequests > 0 && <p className="muted" style={{ marginBottom: 0 }}><Link className="px-link" to="/app/portal/requests">{k.openRequests} open request{k.openRequests > 1 ? 's' : ''}</Link></p>}
        </GlassCard>

        <GlassCard className="c6" tilt={false} delay={0.35}>
          <div className="fx-label">Units ordered per month</div>
          <div style={{ height: 210, marginTop: 10 }}>
            <ResponsiveContainer>
              <BarChart data={d.trend}>
                <CartesianGrid stroke="rgba(148,163,184,.12)" vertical={false} />
                <XAxis dataKey="m" stroke="#8b9bb8" tickLine={false} axisLine={false} />
                <YAxis stroke="#8b9bb8" tickLine={false} axisLine={false} />
                <Tooltip {...tip} />
                <Bar dataKey="units" fill="#3b82f6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        <GlassCard className="c6" delay={0.4}>
          <div className="fx-label">Your top products (last 6 months)</div>
          {!d.topProducts.length && <p className="muted">No orders yet. Your most ordered products will show here.</p>}
          {d.topProducts.map((p) => (
            <div key={p.sku + p.name} className="px-row"><div>{p.name}<br /><small>{p.sku}</small></div><strong>{p.units.toLocaleString()} {p.unit}</strong></div>
          ))}
        </GlassCard>

        <GlassCard className="c6" delay={0.45}>
          <div className="fx-label">Recent orders</div>
          {!d.recentOrders.length && <p className="muted">No orders yet.</p>}
          {d.recentOrders.map((o) => (
            <div key={o.id} className="px-row"><div>{o.number}<br /><small>{fd(o.orderDate)} &middot; {etb(o.total)}</small></div><Pill s={o.status} /></div>
          ))}
          {d.recentOrders.length > 0 && <Link className="px-link" to="/app/portal/orders">View all orders</Link>}
        </GlassCard>

        <GlassCard className="c6" delay={0.5}>
          <div className="fx-label">Recent invoices</div>
          {!d.recentInvoices.length && <p className="muted">No invoices yet.</p>}
          {d.recentInvoices.map((i) => (
            <div key={i.id} className="px-row"><div>{i.number}<br /><small>Due {fd(i.dueDate)} &middot; balance {etb(i.outstanding)}</small></div><Pill s={i.status} /></div>
          ))}
          {d.recentInvoices.length > 0 && <Link className="px-link" to="/app/portal/invoices">View all invoices</Link>}
        </GlassCard>
      </div>
    </div>
  );
}