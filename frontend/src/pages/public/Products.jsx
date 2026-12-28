import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../services/useApi';
import { useSite } from '../../context/SiteContext';
import { tr, safeUrl } from '../../lib/tr';
import { DIVISIONS, divisionOf, isMugoCategory, visibleCategories, visibleProducts } from '../../config/catalog';
import { DIVISION_BANNERS } from '../../config/media';
import Seo from '../../components/public/Seo';
import Async from '../../components/public/Async';
import ProductCard from '../../components/public/ProductCard';
import SoapShowcase from '../../components/public/SoapShowcase';
import Pagination from '../../components/common/Pagination';
import { PageHero, Reveal, SectionHead } from '../../components/public/motion';

export function CategoryTiles({ division, categories }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const planned = division.planned.filter(([, re]) => !categories.some((c) => re.test(c.slug)));
  const toProducts = () => { const el = document.getElementById('all-products'); if (el) el.scrollIntoView({ behavior: 'smooth' }); };
  const pictureFor = (slug) => (division.planned.find(([, re]) => re.test(slug)) || [])[2];
  return (
    <div className="lx-tiles">
      {categories.map((c, i) => {
        const img = c.imageUrl || pictureFor(c.slug);
        return (
          <Reveal key={c.id} delay={(i % 3) * 0.08}>
            <Link to={`/products?category=${c.slug}`} className="lx-tile">
              {img && <img src={img} alt="" loading="lazy" />}
              <strong>{tr(c.name, lang)}</strong>
            </Link>
          </Reveal>
        );
      })}
      {planned.map(([key, , img], i) => (
        <Reveal key={key} delay={(i % 3) * 0.08}>
          <Link to="/products" onClick={toProducts} className="lx-tile">
            <img src={img} alt="" loading="lazy" />
            <strong>{t(`lux.planned.${key}`)}</strong>
            <small>{t(`lux.plannedText.${key}`)}</small>
          </Link>
        </Reveal>
      ))}
    </div>
  );
}

export default function Products() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const site = useSite();
  const [sp, setSp] = useSearchParams();
  const q = sp.get('q') || '';
  const category = sp.get('category') || '';
  const page = Number(sp.get('page') || 1);
  const [text, setText] = useState(q);
  useEffect(() => { setText(q); }, [q]);
  const cats = useApi('/public/categories');
  const { data, meta, loading, error, reload } = useApi('/public/products', { search: q || undefined, category: category || undefined, page, limit: 12 });
  const catalog = safeUrl(site['site.catalog_url']);
  const list = visibleCategories(cats.data);
  const items = visibleProducts(data);
  const current = list.find((c) => c.slug === category);
  const division = current && divisionOf(current);
  const mugo = isMugoCategory(current);

  const upd = (patch) => {
    const n = new URLSearchParams(sp);
    Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    if (!('page' in patch)) n.delete('page');
    setSp(n);
  };

  return (
    <>
      <Seo title={current ? tr(current.name, lang) : t('products.title')} description={t('home.heroSub')} />
      <PageHero
        tone={mugo ? 'mugo' : undefined}
        eyebrow={mugo ? 'MUGO' : division ? t(`lux.div.${division.key}.eyebrow`) : t('lux.heroEyebrow')}
        title={current ? tr(current.name, lang) : t('products.title')}
        text={current ? tr(current.description, lang) : t('home.heroSub')}
        image={current ? current.imageUrl || DIVISION_BANNERS[division.key] : undefined}
      >
        {catalog && <a className="lx-btn gold" href={catalog} target="_blank" rel="noreferrer">{t('products.catalog')}</a>}
      </PageHero>

      <div className="lx-filter"><div className="pub-container">
        <div className="lx-chips">
          <button type="button" className={!category ? 'on' : ''} onClick={() => upd({ category: '' })}>{t('common.all')}</button>
          {list.map((c) => <button type="button" key={c.id} className={category === c.slug ? 'on' : ''} onClick={() => upd({ category: c.slug })}>{tr(c.name, lang)}</button>)}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); upd({ q: text.trim() }); }}>
          <input className="input" placeholder={t('products.placeholder')} value={text} onChange={(e) => setText(e.target.value)} aria-label={t('common.search')} />
          <button className="lx-btn dark">{t('common.search')}</button>
        </form>
      </div></div>

      {mugo && <section className="lx-mugo"><div className="pub-container"><SoapShowcase /></div></section>}

      {!category && !q && page === 1 && DIVISIONS.map((d) => (
        <section key={d.key} className={`lx-section ${d.tone === 'mugo' ? 'mugo' : ''}`}><div className="pub-container">
          <SectionHead eyebrow={t(`lux.div.${d.key}.eyebrow`)} title={t(`lux.div.${d.key}.title`)} />
          <CategoryTiles division={d} categories={list.filter((c) => divisionOf(c).key === d.key)} />
        </div></section>
      ))}

      <section className="lx-section alt" id="all-products"><div className="pub-container">
        {!category && !q && <SectionHead title={t('lux.allProducts')} />}
        <Async loading={loading} error={error} reload={reload}>
          {data && items.length === 0 ? <p className="lx-empty">{t('common.none')}</p> : <div className="lx-grid">{items.map((p, i) => <ProductCard key={p.id} p={p} index={i} />)}</div>}
          <Pagination meta={meta} onPage={(n) => upd({ page: String(n) })} />
        </Async>
      </div></section>
    </>
  );
}
