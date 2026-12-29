import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { SectionHead } from './motion';
import { useTx } from '../../i18n/phrases';
import './range.css';

const PHOTOS = [
  ['faf-range', 'FAF', 'FAF care and cleaning range', 'wide'],
  ['body-care', 'FAF', 'Body wash and conditioner'],
  ['dishwash', 'FAF', 'Dishwashing liquid'],
  ['mugo-range', 'MUGO', 'MUGO laundry soap range', 'wide'],
  ['mugo-laundry', 'MUGO', 'MUGO laundry soap'],
  ['mugo-multipack', 'MUGO', 'MUGO value packs'],
  ['shampoo-packs', 'FAF', 'FAF shampoo packaging', 'wide'],
];

export default function Range() {
  const tx = useTx();
  const [brand, setBrand] = useState('All');
  const [open, setOpen] = useState(null);
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && setOpen(null);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);
  const list = PHOTOS.filter((p) => brand === 'All' || p[1] === brand);
  return (
    <section className="lx-section"><div className="pub-container">
      <SectionHead eyebrow={tx('FAF and MUGO')} title={tx('Our products')} />
      <div className="lx-chips rg-chips">{['All', 'FAF', 'MUGO'].map((b) => <button type="button" key={b} className={b === brand ? 'on' : ''} onClick={() => setBrand(b)}>{tx(b)}</button>)}</div>
      <motion.div layout className="rg">
        <AnimatePresence mode="popLayout">
          {list.map(([id, , title, size]) => (
            <motion.button type="button" key={id} layout className={`rg-item ${size || ''}`} onClick={() => setOpen(id)}
              initial={{ opacity: 0, y: 50, scale: 0.94 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
              viewport={{ once: true, amount: 0.15 }} transition={{ duration: 0.55, ease: [0.2, 0.7, 0.2, 1] }}>
              <motion.img layoutId={`rg-${id}`} src={`/renders/${id}.jpg`} alt={tx(title)} loading="lazy" />
              <span>{tx(title)}</span>
            </motion.button>
          ))}
        </AnimatePresence>
      </motion.div>
    </div>
    <AnimatePresence>
      {open && (
        <motion.div className="rg-zoom" role="dialog" aria-modal="true" onClick={() => setOpen(null)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.img layoutId={`rg-${open}`} src={`/renders/${open}.jpg`} alt="" />
          <button type="button" aria-label="Close" autoFocus>&times;</button>
        </motion.div>
      )}
    </AnimatePresence>
    </section>
  );
}
