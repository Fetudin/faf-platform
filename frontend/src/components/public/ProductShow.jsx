import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

// SAMPLE DATA for the home showcase only. Replace with real products when ready.
const ITEMS = [
  { kind: 'stack', title: 'MUGO Soap', text: 'Our soap, stamped with its name.', tone: '#8c5433' },
  { kind: 'bottle', title: 'Shampoo', text: 'Personal care from our factory.', tone: '#56643f' },
  { kind: 'basin', title: 'FAF Wash Basin', text: 'Sanitary ware for every home.', tone: '#3f5f63' },
];
const BARS = ['#f1e6c9', '#d98a86', '#efd9c0', '#d9814b'];

function Art({ kind }) {
  if (kind === 'bottle') return <div className="ps-bottle"><i /><b>Shampoo</b></div>;
  if (kind === 'basin') return <div className="ps-basin"><i /><u /><b>FAF</b></div>;
  return BARS.map((c, i) => (
    <motion.div key={c} className="ps-bar" style={{ background: c }}
      initial={{ y: -260, rotate: -25, opacity: 0 }} animate={{ y: 0, rotate: i % 2 ? 7 : -7, x: i % 2 ? 26 : -18, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 90, damping: 13, delay: (BARS.length - i) * 0.12 }}>MUGO</motion.div>
  ));
}

export default function ProductShow() {
  const still = useReducedMotion();
  const [n, setN] = useState(0);
  const item = ITEMS[n];
  const [hold, setHold] = useState(false);
  const go = (step) => setN((n + step + ITEMS.length) % ITEMS.length);
  useEffect(() => {
    if (still || hold) return undefined;
    const id = setTimeout(() => setN((n + 1) % ITEMS.length), 5500);
    return () => clearTimeout(id);
  }, [n, still, hold]);

  return (
    <section className="ps" style={{ '--tone': item.tone }} onPointerEnter={(e) => e.pointerType === 'mouse' && setHold(true)} onPointerLeave={() => setHold(false)}>
      {Array.from({ length: 12 }, (_, i) => <span key={i} className="ps-bubble" style={{ left: `${(i * 37) % 100}%`, width: 10 + (i % 4) * 12, height: 10 + (i % 4) * 12, animationDelay: `${i * -1.3}s` }} />)}
      <AnimatePresence mode="wait">
        <motion.div key={n} className="pub-container ps-slide"
          drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.2}
          onDragEnd={(e, info) => Math.abs(info.offset.x) > 70 && go(info.offset.x < 0 ? 1 : -1)}
          initial={still ? false : { opacity: 0, x: 120, scale: 0.92, filter: 'blur(14px)' }}
          animate={{ opacity: 1, x: 0, scale: 1, filter: 'blur(0px)' }}
          exit={{ opacity: 0, x: -120, scale: 1.08, filter: 'blur(14px)' }}
          transition={{ duration: 0.45, ease: [0.2, 0.7, 0.2, 1] }}>
          <div>
            <span className="lx-eyebrow">Sample showcase</span>
            <h1>{item.title}</h1>
            <p>{item.text}</p>
            <Link to="/products" className="lx-btn gold">Browse products</Link>
          </div>
          <div className="ps-art"><Art kind={item.kind} /><div className="ps-slab" /></div>
        </motion.div>
      </AnimatePresence>
      <div className="ps-dots">{ITEMS.map((it, i) => <button type="button" key={it.title} className={i === n ? 'on' : ''} onClick={() => setN(i)} aria-label={it.title} />)}</div>
    </section>
  );
}
