import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useTx } from '../../i18n/phrases';

// Showcase slides. Pictures are in public/renders/.
const ITEMS = [
  { image: '/renders/mugo-hero.jpg', title: ['MUGO', 'Laundry Soap'], text: 'Extra cleaning power for clothes.', tags: ['Clothes washing soap', '200g'] },
  { image: '/renders/body-care.jpg', title: ['FAF', 'Body Care'], text: 'Body wash and conditioner.', tags: ['Body wash', 'Conditioner'] },
  { image: '/renders/dishwash.jpg', tall: true, title: ['Dishwashing', 'Liquid'], text: 'Tough on grease, gentle on hands.', tags: ['750 ml'] },
  { image: '/renders/faf-range.jpg', title: ['The FAF', 'Range'], text: 'Care and cleaning from one manufacturer.', tags: ['Personal care', 'Cleaning'] },
];

export default function ProductShow() {
  const still = useReducedMotion();
  const tx = useTx();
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
        <motion.div key={item.image} className={`ps-media ${item.tall ? 'tall' : ''}`}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.1 }}
          onPanEnd={(e, info) => Math.abs(info.offset.x) > 60 && go(info.offset.x < 0 ? 1 : -1)}>
          <div className="ps-blur" style={{ backgroundImage: `url(${item.image})` }} />
          <div className="ps-frame">
            <motion.img src={item.image} alt={item.title.map(tx).join(' ')} draggable="false"
              initial={{ scale: 1.1 }} animate={{ scale: 1 }} transition={{ duration: still ? 0 : 6, ease: 'easeOut' }} />
          </div>
        </motion.div>
      </AnimatePresence>
      <div className="ps-shade" />
      <motion.div key={n} className="pub-container ps-copy" initial="from" animate="to" transition={{ staggerChildren: 0.09 }}>
        {[
          <span className="ps-eyebrow" key="e"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z" /></svg>{tx('FAF Sanitary Manufacturing')}</span>,
          <h1 key="h">{tx(item.title[0])}<br />{tx(item.title[1])}</h1>,
          <p key="p">{tx(item.text)}</p>,
          <div key="a"><Link to="/products" className="lx-btn gold">{tx('Browse Products')} &rarr;</Link></div>,
          <ul className="ps-tags" key="t">{item.tags.map((t) => <li key={t}>{tx(t)}</li>)}</ul>,
        ].map((child) => (
          <motion.div key={child.key} variants={{ from: { opacity: 0, y: still ? 0 : 24 }, to: { opacity: 1, y: 0 } }} transition={{ duration: 0.6 }}>{child}</motion.div>
        ))}
      </motion.div>
      <div className="ps-dots">
        {ITEMS.map((s, i) => <button key={s.image} type="button" className={i === n ? 'on' : ''} onClick={() => setN(i)} aria-label={`Show ${s.title.join(' ')}`} />)}
      </div>
    </section>
  );
}
