import { Link, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'motion/react';
import { useApi } from '../../services/useApi';
import { tr, safeUrl } from '../../lib/tr';
import { brandOf, isMugo } from '../../config/catalog';
import Seo from '../../components/public/Seo';
import Async from '../../components/public/Async';
import Paragraphs from '../../components/public/Paragraphs';
import ProductCard from '../../components/public/ProductCard';
import ProductGallery, { isVideoUrl } from '../../components/public/ProductGallery';
import SoapShowcase from '../../components/public/SoapShowcase';
import { Carousel, Reveal, SectionHead } from '../../components/public/motion';

export default function ProductDetail() {
  const { slug } = useParams();
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { data, loading, error, reload } = useApi(`/public/products/${slug}`);
  const p = data && data.product;
  const { state } = useLocation();
  const card = !p && state && state.card && state.card.slug === slug ? state.card : null;
  const cardImg = card && card.images && card.images[0] && card.images[0].url;
  const brand = p ? brandOf(p) : '';
  const mugo = isMugo(p);
  const videos = p ? p.downloads.filter((d) => isVideoUrl(d.url)).map((d) => d.url) : [];
  const files = p ? p.downloads.filter((d) => !isVideoUrl(d.url) && safeUrl(d.url)) : [];
  const specs = p && Array.isArray(p.specs) ? p.specs : [];

  return (
    <div className={`lx-detail ${mugo ? 'mugo' : ''}`}>
      <div className="pub-container">
        <Link to="/products" className="lx-back">&larr; {t('nav.products')}</Link>
        {card && (
          <div className="lx-split top">
            <motion.div layoutId={`product-${slug}`} className="lx-stage">{cardImg ? <img className="lx-fill" src={cardImg} alt="" /> : <div className="lx-ph" aria-hidden="true">{brandOf(card) || 'FAF'}</div>}</motion.div>
            <div className="lx-info"><h1>{tr(card.name, lang)}</h1><div className="lx-skel short" /></div>
          </div>
        )}
        <Async loading={loading && !card} error={error} reload={reload}>
          {p && (<>
            <Seo title={tr(p.name, lang)} description={tr(p.description, lang).slice(0, 160)} image={p.images[0] && p.images[0].url}
              jsonLd={{ '@context': 'https://schema.org', '@type': 'Product', name: tr(p.name, 'en'), sku: p.sku, image: p.images.map((i) => i.url), description: tr(p.description, 'en'), ...(brand ? { brand: { '@type': 'Brand', name: brand } } : {}) }} />
            <div className="lx-split top" key={p.slug}>
              <ProductGallery key={p.slug} shared={`product-${p.slug}`} images={p.images} videos={videos} name={tr(p.name, lang)} fallback={mugo ? <SoapShowcase /> : <div className="lx-ph" aria-hidden="true">{brand || 'FAF'}</div>} />
              <Reveal className="lx-info">
                <span className="lx-eyebrow">{[brand, tr(p.category && p.category.name, lang)].filter(Boolean).join(' · ')}</span>
                <h1>{tr(p.name, lang)}</h1>
                <p className="lx-sku">{t('common.code')}: {p.sku}</p>
                {tr(p.description, lang) ? <Paragraphs text={tr(p.description, lang)} /> : <p className="lx-empty">{t('lux.noDescription')}</p>}
                <h2>{t('products.specs')}</h2>
                {specs.length > 0 ? <dl className="lx-specs">{specs.map((s, i) => <div key={i}><dt>{s.label}</dt><dd>{s.value}</dd></div>)}</dl> : <p className="lx-empty">{t('lux.noSpecs')}</p>}
                {files.length > 0 && (<>
                  <h2>{t('products.downloads')}</h2>
                  {files.map((d) => <div key={d.url}><a href={d.url} target="_blank" rel="noreferrer">{tr(d.label, lang)}</a></div>)}
                </>)}
                <Link className="lx-btn gold" to={`/contact?product=${encodeURIComponent(`${p.sku} ${tr(p.name, 'en')}`)}`}>{t('products.inquire')}</Link>
              </Reveal>
            </div>
            {mugo && p.images.length > 0 && <section className="lx-mugo inset"><SoapShowcase /></section>}
            {data.related.length > 0 && (<section className="lx-section"><SectionHead title={t('products.related')} /><Carousel>{data.related.map((r, i) => <ProductCard key={r.id} p={r} index={i} />)}</Carousel></section>)}
          </>)}
        </Async>
      </div>
    </div>
  );
}
