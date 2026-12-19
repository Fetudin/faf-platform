import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { tr } from '../../lib/tr';

export default function ProductCard({ p }) {
  const { i18n } = useTranslation();
  const lang = i18n.language;
  const img = p.images && p.images[0] && p.images[0].url;
  return (
    <Link to={`/products/${p.slug}`} className="pub-card">
      {img ? <img src={img} alt={tr(p.name, lang)} loading="lazy" /> : <div className="pub-ph" aria-hidden="true">FAF</div>}
      <div className="pub-card-body">
        <div className="muted" style={{ fontSize: 12 }}>{tr(p.category && p.category.name, lang)}</div>
        <strong>{tr(p.name, lang)}</strong>
        <div className="muted" style={{ fontSize: 12 }}>{p.sku}</div>
      </div>
    </Link>
  );
}