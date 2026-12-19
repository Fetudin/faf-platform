import GlassCard from './GlassCard'
import AnimatedNumber from './AnimatedNumber'

export default function StatCard({ icon: Icon, label, value, prefix = '', suffix = '', delta, delay = 0 }) {
  const up = delta >= 0
  return (
    <GlassCard delay={delay} className="c3">
      <div className="stat">
        <div className="stat-ico"><Icon size={22} color="#7dd3fc" /></div>
        <div>
          <div className="fx-label">{label}</div>
          <div className="stat-val">
            {prefix}<AnimatedNumber value={value} />{suffix}
          </div>
          {delta !== undefined && (
            <div className={`delta ${up ? 'up' : 'down'}`}>{up ? '▲' : '▼'} {Math.abs(delta)}% vs last month</div>
          )}
        </div>
      </div>
    </GlassCard>
  )
}