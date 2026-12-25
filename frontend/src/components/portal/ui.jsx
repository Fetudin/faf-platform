import { motion } from 'framer-motion';

export const etb = (n) => 'ETB ' + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
export const fd = (x) => (x ? new Date(x).toLocaleDateString() : '-');
export const pretty = (s) => String(s || '').replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
export const Pill = ({ s }) => <span className="px-st" data-s={s}>{pretty(s)}</span>;

const STEPS = ['REQUESTED', 'APPROVED', 'IN_PRODUCTION', 'READY', 'SHIPPED', 'DELIVERED'];
export function Timeline({ status }) {
  const idx = STEPS.indexOf(status);
  return (
    <div className="px-tl">
      {STEPS.map((s, i) => (
        <div key={s} className={`px-step ${idx >= 0 && i <= idx ? 'done' : ''} ${i === idx ? 'now' : ''}`}>
          <motion.i initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: i * 0.07 }} />
          <span>{pretty(s)}</span>
        </div>
      ))}
    </div>
  );
}

// first: { body, at, who }, messages: [{ id, body, at, who, side }], mine: 'distributor' | 'staff'
export function Thread({ first, messages, mine }) {
  const all = [{ id: 'first', body: first.body, at: first.at, who: first.who, side: 'distributor' }, ...messages];
  return (
    <div className="px-thread">
      {all.map((m) => (
        <div key={m.id} className={`px-bubble ${m.side === mine ? 'mine' : ''}`}>
          <div className="px-who">{m.who} &middot; {new Date(m.at).toLocaleString()}</div>
          {m.body}
        </div>
      ))}
    </div>
  );
}