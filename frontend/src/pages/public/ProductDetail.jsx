import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../services/useApi';
import { tr, safeUrl } from '../../lib/tr';
import Seo from '../../components/public/Seo';
import Async from '../../components/public/Async';
import Paragraphs from '../../components/public/Paragraphs';
import ProductCard from '../../components/public/ProductCard';

export default function ProductDetail() {
  const { slug } = useParams();
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { data, loading, error, reload } = useApi(`/public/products/${slug}`);
  const [idx, setIdx] = useState(0);
  const p = data && data.product;

  return (
    <div className="pub-container pub-page">
      <Link to="/products" className="muted">&larr; {t('nav.products')}</Link>
      <Async loading={loading} error={error} reload={reload}>
        {p && (<>
          <Seo title={tr(p.name, lang)} description={tr(p.description, lang).slice(0, 160)} image={p.images[0] && p.images[0].url}
            jsonLd={{ '@context': 'https://schema.org', '@type': 'Product', name: tr(p.name, 'en'), sku: p.sku, image: p.images.map((i) => i.url), description: tr(p.description, 'en'), brand: { '@type': 'Brand', name: 'FAF' } }} />
          <div className="pub-split" style={{ marginTop: 16 }}>
            <div>
              {p.images.length ? <img className="pub-main-img" src={p.images[Math.min(idx, p.images.length - 1)].url} alt={tr(p.name, lang)} /> : <div className="pub-ph pub-main-img" aria-hidden="true">FAF</div>}
              {p.images.length > 1 && <div className="thumb-grid" style={{ marginTop: 10 }}>{p.images.map((im, i) => <img key={im.url} src={im.url} alt="" className="upload-thumb" style={{ cursor: 'pointer', outline: i === idx ? '2px solid var(--primary)' : 'none' }} onClick={() => setIdx(i)} />)}</div>}
            </div>
            <div>
              <h1>{tr(p.name, lang)}</h1>
              <p className="muted">{t('common.code')}: {p.sku} · {t('common.category')}: {tr(p.category && p.category.name, lang)}</p>
              <Paragraphs text={tr(p.description, lang)} />
              {Array.isArray(p.specs) && p.specs.length > 0 && (<>
                <h2>{t('products.specs')}</h2>
                <table className="table"><tbody>{p.specs.map((s, i) => <tr key={i}><th style={{ width: '40%' }}>{s.label}</th><td>{s.value}</td></tr>)}</tbody></table>
              </>)}
              {p.downloads.length > 0 && (<>
                <h2 style={{ marginTop: 16 }}>{t('products.downloads')}</h2>
                {p.downloads.map((d) => safeUrl(d.url) && <div key={d.url}><a href={d.url} target="_blank" rel="noreferrer">{tr(d.label, lang)}</a></div>)}
              </>)}
              <p style={{ marginTop: 20 }}><Link className="btn btn-primary" to={`/contact?product=${encodeURIComponent(`${p.sku} ${tr(p.name, 'en')}`)}`}>{t('products.inquire')}</Link></p>
            </div>
          </div>
          {data.related.length > 0 && (<><h2 style={{ marginTop: 40 }}>{t('products.related')}</h2><div className="pub-grid">{data.related.map((r) => <ProductCard key={r.id} p={r} />)}</div></>)}
        </>)}
      </Async>
    </div>
  );
}