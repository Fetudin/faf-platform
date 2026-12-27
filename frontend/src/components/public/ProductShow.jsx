import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

// Showcase slides. Pictures are in public/renders/.
const ITEMS = [
  { image: '/renders/mugo-wide.jpg', phone: '/renders/mugo.jpg', title: 'MUGO Soap', text: 'Our soap, stamped with its name.' },
  { image: '/renders/mugo-laundry.jpg', card: true, title: 'MUGO Laundry Soap', text: 'Extra cleaning power for clothes.' },
  { image: '/renders/body-care.jpg', card: true, title: 'FAF Body Care', text: 'Body wash and conditioner.' },
  { image: '/renders/dishwash.jpg', card: true, title: 'Dishwashing Liquid', text: 'Tough on grease, gentle on hands.' },
  { image: '/renders/faf-range.jpg', card: true, title: 'The FAF Range', text: 'Care and cleaning from one manufacturer.' },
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
        <motion.div key={item.image} className={`ps-media ${item.phone ? 'own' : ''} ${item.card ? 'card' : ''}`}
          initial={{ opacity: 0, scale: 1.08 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
          transition={{ opacity: { duration: 1.1 }, scale: { duration: still ? 0 : 6, ease: 'easeOut' } }}
          onPanEnd={(e, info) => Math.abs(info.offset.x) > 60 && go(info.offset.x < 0 ? 1 : -1)}>
          {item.card && <div className="ps-blur" style={{ backgroundImage: `url(${item.image})` }} />}
          <picture>
            {item.phone && <source media="(max-width: 800px)" srcSet={item.phone} />}
            <img src={item.image} alt={item.title} className="ps-photo" draggable="false" />
          </picture>
        </motion.div>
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
