import { lazy, Suspense, Component, useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Package, Boxes, AlertTriangle } from 'lucide-react'
import { FiRefreshCw } from 'react-icons/fi'
import api from '../../services/api'
import { loadWarehouseData } from '../../services/warehouseSource'
import '../../styles/dashboard-theme.css'
import '../../styles/warehouse3d.css'
import GlassCard from '../../components/fx/GlassCard'
import StatCard from '../../components/fx/StatCard'
import { COLORS, STATUS_TEXT, statusOf, MOCK_WAREHOUSES, MOCK_ITEMS } from '../../components/fx/three/warehouseData'

const WarehouseScene = lazy(() => import('../../components/fx/three/WarehouseScene'))

class SceneGuard extends Component {
  state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  render() {
    return this.state.bad
      ? <div className="w3-empty">3D view is not available on this device (WebGL is disabled).</div>
      : this.props.children
  }
}

const fq = (n) => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 3 })

export default function Warehouse3D() {
  const nav = useNavigate()
  const [data, setData] = useState({ whs: [], byWh: {}, demo: false })
  const [loading, setLoading] = useState(true)
  const [wid, setWid] = useState('')
  const [sel, setSel] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    let whs = []
    let byWh = {}
    let demo = false
    try {
      const src = await loadWarehouseData()
      if (src.whs.length && Object.values(src.byWh).some((a) => a.length)) { whs = src.whs; byWh = src.byWh } else demo = true
    } catch (e) {
      demo = true
    }
    if (demo) { whs = MOCK_WAREHOUSES; byWh = MOCK_ITEMS }
    setData({ whs, byWh, demo })
    setWid((cur) => {
      if (whs.some((x) => x.id === cur)) return cur
      return (whs.find((x) => (byWh[x.id] || []).length) || whs[0]).id
    })
    setSel(null)
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const items = useMemo(() => data.byWh[wid] || [], [data, wid])
  const counts = useMemo(() => {
    const c = { ok: 0, low: 0, critical: 0 }
    items.forEach((i) => { c[statusOf(i)]++ })
    return c
  }, [items])
  const attention = useMemo(
    () => items.filter((i) => statusOf(i) !== 'ok').sort((a, b) => (statusOf(a) === 'critical' ? -1 : 1) - (statusOf(b) === 'critical' ? -1 : 1)),
    [items]
  )
  const item = items.find((i) => i.id === sel)
  const st = item ? statusOf(item) : null
  const wh = data.whs.find((x) => x.id === wid)

  if (loading) return <div className="fx" style={{ minHeight: 400 }}>Loading...</div>

  return (
    <div className="fx">
      <div className="w3-head">
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="fx-title">Warehouse <span className="fx-glow">3D View</span>
            {data.demo && <span className="fx-demo">demo data</span>}
          </h1>
          <div className="fx-sub">
            {wh ? `${wh.code} Â· ${wh.name}` : ''}
            {data.demo ? ' Â· add real stock in Inventory and this page switches to it automatically' : ''}
          </div>
        </motion.div>
        <button className="w3-refresh" onClick={load}><FiRefreshCw /> Refresh</button>
      </div>

      <div className="w3-tabs">
        {data.whs.map((w) => (
          <button key={w.id} className={`w3-tab ${w.id === wid ? 'active' : ''}`} onClick={() => { setWid(w.id); setSel(null) }}>
            {w.code}
          </button>
        ))}
      </div>

      <div className="fx-grid">
        <StatCard icon={Package} label="Items stocked" value={items.length} delay={0.02} />
        <StatCard icon={Boxes} label="Healthy" value={counts.ok} delay={0.08} />
        <StatCard icon={AlertTriangle} label="Below minimum" value={counts.low} delay={0.14} />
        <StatCard icon={AlertTriangle} label="Critical" value={counts.critical} delay={0.2} />

        <GlassCard className="c8 w3-scene" tilt={false} delay={0.25}>
          <div className="w3-canvas">
            <SceneGuard>
              <Suspense fallback={null}>
                <WarehouseScene key={wid + (data.demo ? 'd' : 'r')} items={items} selectedId={sel} onSelect={setSel} />
              </Suspense>
            </SceneGuard>
          </div>
          {!items.length && <div className="w3-empty">This warehouse has no stock yet.</div>}
          <div className="w3-hint">Drag to rotate Â· Scroll to zoom Â· Click a box</div>
          <div className="w3-legend">
            {['ok', 'low', 'critical'].map((k) => (
              <span key={k}><i style={{ background: COLORS[k] }} />{STATUS_TEXT[k]}</span>
            ))}
            <span>Box height = how full</span>
          </div>
        </GlassCard>

        <GlassCard className="c4" tilt={false} delay={0.3}>
          <div className="fx-label">Selected item</div>
          {!item ? (
            <p className="w3-muted" style={{ marginTop: 10 }}>Click any box on the racks to see its details.</p>
          ) : (
            <>
              <div className="w3-name">{item.name}</div>
              <div className="w3-muted">{item.sku}</div>
              <span className={`w3-st ${st}`}>{STATUS_TEXT[st]}</span>
              <div className="w3-row"><span className="w3-muted">In this warehouse</span><b>{fq(item.qty)} {item.unit}</b></div>
              {item.total != null && item.total !== item.qty && (
                <div className="w3-row"><span className="w3-muted">Total, all warehouses</span><b>{fq(item.total)} {item.unit}</b></div>
              )}
              <div className="w3-row"><span className="w3-muted">Minimum level</span><b>{fq(item.min)} {item.unit}</b></div>
              {item.min > 0 && (
                <div className={`bar ${st !== 'ok' ? 'low' : ''}`} style={{ marginTop: 12 }}>
                  <motion.i key={item.id} initial={{ width: 0 }}
                    animate={{ width: Math.min(100, ((item.total != null ? item.total : item.qty) / item.min) * 100) + '%' }}
                    transition={{ duration: 0.8 }} />
                </div>
              )}
              {data.demo
                ? <p className="w3-muted" style={{ marginTop: 14 }}>Demo item. It is not in your database.</p>
                : <button className="w3-btn" onClick={() => nav('/app/inventory')}>Open Inventory</button>}
            </>
          )}

          <div className="fx-label" style={{ marginTop: 22 }}>Needs attention</div>
          {!attention.length && <p className="w3-muted" style={{ marginTop: 10 }}>Everything is healthy.</p>}
          <div style={{ maxHeight: 210, overflowY: 'auto', marginTop: 6 }}>
            {attention.map((a) => (
              <button key={a.id} className="w3-attn" onClick={() => setSel(a.id)}>
                <span style={{ display: 'flex', alignItems: 'center' }}>
                  <i className="w3-dot" style={{ background: COLORS[statusOf(a)] }} />{a.name}
                </span>
                <span className="w3-muted">{fq(a.qty)} / {fq(a.min)}</span>
              </button>
            ))}
          </div>
        </GlassCard>
      </div>
    </div>
  )
}