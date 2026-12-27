import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'motion/react';
import { FiArrowUpRight } from 'react-icons/fi';
import { tr } from '../../lib/tr';
import { brandOf, isMugo } from '../../config/catalog';
import ImageReveal from './ImageReveal';

export default function ProductCard({ p, index = 0 }) {
  const { i18n } = useTranslation();
  const lang = i18n.language;
  const img = p.images && p.images[0] && p.images[0].url;
  const brand = brandOf(p);
  // Only the card being opened gets the shared id, so the same product in two lists cannot clash.
  const [armed, setArmed] = useState(false);
  return (
    <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.15 }}
      whileHover={{ y: -6 }} transition={{ duration: 0.4, delay: (index % 4) * 0.06 }}>
      <Link to={`/products/${p.slug}`} state={{ card: p }} className={`lx-card ${isMugo(p) ? 'mugo' : ''}`}
        onPointerDown={() => setArmed(true)} onKeyDown={(e) => e.key === 'Enter' && setArmed(true)}>
        <motion.div layoutId={armed ? `product-${p.slug}` : undefined} className="lx-card-media">
          {img ? <ImageReveal src={img} alt={tr(p.name, lang)} /> : <div className="lx-ph" aria-hidden="true">{brand || 'FAF'}</div>}
          {brand && <span className="lx-badge">{brand}</span>}
        </motion.div>
        <div className="lx-card-body">
          <span>{tr(p.category && p.category.name, lang)}</span>
          <strong>{tr(p.name, lang)}</strong>
          <small>{p.sku}</small>
          <FiArrowUpRight aria-hidden="true" />
        </div>
      </Link>
    </motion.div>
  );
}
