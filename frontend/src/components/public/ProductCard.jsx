import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FiArrowUpRight } from 'react-icons/fi';
import { tr } from '../../lib/tr';
import { brandOf, isMugo } from '../../config/catalog';

export default function ProductCard({ p }) {
  const { i18n } = useTranslation();
  const lang = i18n.language;
  const img = p.images && p.images[0] && p.images[0].url;
  const brand = brandOf(p);
  return (
    <Link to={`/products/${p.slug}`} className={`lx-card ${isMugo(p) ? 'mugo' : ''}`}>
      <div className="lx-card-media">
        {img ? <img src={img} alt={tr(p.name, lang)} loading="lazy" /> : <div className="lx-ph" aria-hidden="true">{brand || 'FAF'}</div>}
        {brand && <span className="lx-badge">{brand}</span>}
      </div>
      <div className="lx-card-body">
        <span>{tr(p.category && p.category.name, lang)}</span>
        <strong>{tr(p.name, lang)}</strong>
        <small>{p.sku}</small>
        <FiArrowUpRight aria-hidden="true" />
      </div>
    </Link>
  );
}
