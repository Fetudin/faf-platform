import { lazy, Suspense, Component } from 'react'
import { motion } from 'framer-motion'
import { TrendingUp, ShoppingCart, Boxes, Factory, AlertTriangle } from 'lucide-react'
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid,
  BarChart, Bar, PieChart, Pie, Cell,
} from 'recharts'
import '../../styles/dashboard-theme.css'
import GlassCard from '../../components/fx/GlassCard'
import StatCard from '../../components/fx/StatCard'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useOverview } from '../../hooks/useOverview'
import DashboardExtras from './DashboardExtras'

const HeroScene = lazy(() => import('../../components/fx/three/HeroScene'))

class SceneGuard extends Component {
  state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  render() { return this.state.bad ? null : this.props.children }
}

const COLORS = ['#c9a34a', '#e2c27a', '#8a6a24', '#34d399', '#fbbf24']
const tip = {
  contentStyle: { background: 'rgba(5,8,22,.92)', border: '1px solid rgba(96,165,250,.3)', borderRadius: 12, color: '#e6edf7' },
  labelStyle: { color: '#8b9bb8' },
}

function OverviewInner() {
  const { data: d, isLoading } = useOverview()
  if (isLoading || !d) return <div className="fx" style={{ minHeight: 400 }}>Loading...</div>

  return (
    <div className="fx">
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="fx-title">Operations <span className="fx-glow">Control Center</span>
          {d.demo && <span className="fx-demo">demo data</span>}
        </h1>
        <div className="fx-sub">{new Date().toDateString()} · FAF Sanitary Manufacturing PLC</div>
      </motion.div>

      <DashboardExtras />

      <div className="fx-grid">
        <StatCard icon={TrendingUp} label="Sales (month)" value={d.kpis.sales} prefix="ETB " delta={d.kpis.salesDelta} delay={0.05} />
        <StatCard icon={ShoppingCart} label="Open orders" value={d.kpis.orders} delta={d.kpis.ordersDelta} delay={0.12} />
        <StatCard icon={Boxes} label="Stock value" value={d.kpis.stockValue} prefix="ETB " delta={d.kpis.stockDelta} delay={0.19} />
        <StatCard icon={Factory} label="Units produced" value={d.kpis.output} delta={d.kpis.outputDelta} delay={0.26} />

        <GlassCard className="c8 hero" tilt={false} delay={0.3}>
          <div className="hero-canvas">
            <SceneGuard><Suspense fallback={null}><HeroScene /></Suspense></SceneGuard>
          </div>
          <div className="hero-text">
            <h2>Factory pulse, <span className="fx-glow">live</span></h2>
            <div className="hero-pills">
              <span className="pill">Production on target</span>
              <span className="pill">{d.lowStock.length} stock alerts</span>
              <span className="pill">{d.requests.length} open requests</span>
            </div>
          </div>
        </GlassCard>

        <GlassCard className="c4" delay={0.35}>
          <div className="fx-label" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <AlertTriangle size={14} color="#fbbf24" /> Low stock alerts
          </div>
          {d.lowStock.map((s, i) => (
            <motion.div key={s.name} className="alert-row" style={{ display: 'block' }}
              initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5 + i * 0.08 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span>{s.name}</span><span style={{ color: '#8b9bb8' }}>{s.qty} / {s.min}</span>
              </div>
              <div className={`bar ${s.qty / s.min < 0.3 ? 'low' : ''}`}>
                <motion.i initial={{ width: 0 }} animate={{ width: Math.min(100, (s.qty / s.min) * 100) + '%' }}
                  transition={{ duration: 1, delay: 0.6 + i * 0.08 }} />
              </div>
            </motion.div>
          ))}
        </GlassCard>

        <GlassCard className="c8" delay={0.4} tilt={false}>
          <div className="fx-label">Sales vs target (ETB millions)</div>
          <div style={{ height: 260, marginTop: 10 }}>
            <ResponsiveContainer>
              <AreaChart data={d.salesTrend}>
                <defs>
                  <linearGradient id="gs" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#c9a34a" stopOpacity={0.6} />
                    <stop offset="100%" stopColor="#c9a34a" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(148,163,184,.12)" vertical={false} />
                <XAxis dataKey="m" stroke="#8b9bb8" tickLine={false} axisLine={false} />
                <YAxis stroke="#8b9bb8" tickLine={false} axisLine={false} />
                <Tooltip {...tip} />
                <Area type="monotone" dataKey="target" stroke="#8a6a24" strokeDasharray="5 5" fill="none" />
                <Area type="monotone" dataKey="sales" stroke="#e2c27a" strokeWidth={2.5} fill="url(#gs)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        <GlassCard className="c4" delay={0.45} tilt={false}>
          <div className="fx-label">Stock by category (%)</div>
          <div style={{ height: 260 }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie data={d.stockByCategory} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={4} stroke="none">
                  {d.stockByCategory.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip {...tip} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        <GlassCard className="c6" delay={0.5} tilt={false}>
          <div className="fx-label">Production output vs target</div>
          <div style={{ height: 230, marginTop: 10 }}>
            <ResponsiveContainer>
              <BarChart data={d.production}>
                <CartesianGrid stroke="rgba(148,163,184,.12)" vertical={false} />
                <XAxis dataKey="w" stroke="#8b9bb8" tickLine={false} axisLine={false} />
                <YAxis stroke="#8b9bb8" tickLine={false} axisLine={false} />
                <Tooltip {...tip} />
                <Bar dataKey="target" fill="rgba(139,92,246,.45)" radius={[6, 6, 0, 0]} />
                <Bar dataKey="output" fill="#e2c27a" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        <GlassCard className="c6" delay={0.55}>
          <div className="fx-label">Recent distributor requests</div>
          {d.requests.map((r, i) => (
            <motion.div key={r.id} className="alert-row"
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 + i * 0.08 }}>
              <div>
                <div style={{ fontSize: 14 }}>{r.who}</div>
                <div style={{ fontSize: 12, color: '#8b9bb8' }}>{r.id} · {r.type}</div>
              </div>
              <span className={`badge ${r.status}`}>{r.status}</span>
            </motion.div>
          ))}
        </GlassCard>
      </div>
    </div>
  )
}
const qc = new QueryClient()
export default function Overview() {
  return <QueryClientProvider client={qc}><OverviewInner /></QueryClientProvider>
}
