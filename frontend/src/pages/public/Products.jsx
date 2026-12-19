import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../services/useApi';
import { useSite } from '../../context/SiteContext';
import { tr, safeUrl } from '../../lib/tr';
import Seo from '../../components/public/Seo';
import Async from '../../components/public/Async';
import ProductCard from '../../components/public/ProductCard';
import Pagination from '../../components/common/Pagination';

export default function Products() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const site = useSite();
  const [sp, setSp] = useSearchParams();
  const q = sp.get('q') || '';
  const category = sp.get('category') || '';
  const page = Number(sp.get('page') || 1);
  const [text, setText] = useState(q);
  const cats = useApi('/public/categories');
  const { data, meta, loading, error, reload } = useApi('/public/products', { search: q || undefined, category: category || undefined, page, limit: 12 });
  const catalog = safeUrl(site['site.catalog_url']);

  const upd = (patch) => {
    const n = new URLSearchParams(sp);
    Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    if (!('page' in patch)) n.delete('page');
    setSp(n);
  };

  return (
    <div className="pub-container pub-page">
      <Seo title={t('products.title')} description={t('home.heroSub')} />
      <div className="pub-head"><h1>{t('products.title')}</h1>
        {catalog && <a className="btn btn-primary" href={catalog} target="_blank" rel="noreferrer">{t('products.catalog')}</a>}</div>
      <form className="toolbar" onSubmit={(e) => { e.preventDefault(); upd({ q: text.trim() }); }}>
        <input className="input" style={{ maxWidth: 320 }} placeholder={t('products.placeholder')} value={text} onChange={(e) => setText(e.target.value)} aria-label={t('common.search')} />
        <button className="btn">{t('common.search')}</button>
      </form>
      <div className="pub-chips">
        <button className={`pub-chip ${!category ? 'on' : ''}`} onClick={() => upd({ category: '' })}>{t('common.all')}</button>
        {(cats.data || []).map((c) => <button key={c.id} className={`pub-chip ${category === c.slug ? 'on' : ''}`} onClick={() => upd({ category: c.slug })}>{tr(c.name, lang)}</button>)}
      </div>
      <Async loading={loading} error={error} reload={reload}>
        {data && data.length === 0 ? <p className="muted">{t('common.none')}</p> : <div className="pub-grid">{(data || []).map((p) => <ProductCard key={p.id} p={p} />)}</div>}
        <Pagination meta={meta} onPage={(n) => upd({ page: String(n) })} />
      </Async>
    </div>
  );
}