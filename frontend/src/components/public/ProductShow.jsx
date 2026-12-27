import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

// Showcase slides. The pictures are 3D renders: replace them in public/renders/ with real product photos.
const ITEMS = [
  { image: '/renders/mugo-wide.jpg', phone: '/renders/mugo.jpg', title: 'MUGO Soap', text: 'Our soap, stamped with its name.' },
  { image: '/renders/bottle.jpg', title: 'Shampoo', text: 'Personal care from our factory.' },
  { image: '/renders/basin.jpg', title: 'FAF Wash Basin', text: 'Sanitary ware for every home.' },
];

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
    <section className="ps" onPointerEnter={(e) => e.pointerType === 'mouse' && setHold(true)} onPointerLeave={() => setHold(false)}>
      <AnimatePresence initial={false}>
        <motion.picture key={item.image} className={`ps-media ${item.phone ? 'own' : ''}`}
          initial={{ opacity: 0, scale: 1.08 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
          transition={{ opacity: { duration: 1.1 }, scale: { duration: still ? 0 : 6, ease: 'easeOut' } }}
          onPanEnd={(e, info) => Math.abs(info.offset.x) > 60 && go(info.offset.x < 0 ? 1 : -1)}>
          {item.phone && <source media="(max-width: 800px)" srcSet={item.phone} />}
          <img src={item.image} alt={item.title} className="ps-photo" draggable="false" />
        </motion.picture>
      </AnimatePresence>
      <div className="ps-shade" />
      <motion.div key={n} className="pub-container ps-copy" initial={still ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
        <span className="lx-eyebrow">FAF Sanitary Manufacturing</span>
        <h1>{item.title}</h1>
        <p>{item.text}</p>
        <Link to="/products" className="lx-btn gold">Browse products</Link>
      </motion.div>
      <div className="ps-dots">{ITEMS.map((it, i) => <button type="button" key={it.title} className={i === n ? 'on' : ''} onClick={() => setN(i)} aria-label={it.title} />)}</div>
    </section>
  );
}
