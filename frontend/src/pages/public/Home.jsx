import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../services/useApi';
import { tr, fmtDate } from '../../lib/tr';
import Seo from '../../components/public/Seo';
import Async from '../../components/public/Async';
import SmartLink from '../../components/public/SmartLink';
import ProductCard from '../../components/public/ProductCard';

export default function Home() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { data, loading, error, reload } = useApi('/public/home');
  const [slide, setSlide] = useState(0);
  const banners = (data && data.banners) || [];

  useEffect(() => {
    if (banners.length < 2) return undefined;
    const id = setInterval(() => setSlide((s) => (s + 1) % banners.length), 6000);
    return () => clearInterval(id);
  }, [banners.length]);

  const b = banners.length ? banners[slide % banners.length] : null;
  const bg = b ? { backgroundImage: `linear-gradient(rgba(11,94,215,.72), rgba(0,166,200,.45)), url("${b.imageUrl}")` } : undefined;

  return (
    <>
      <Seo title={t('nav.home')} description={t('home.heroSub')} jsonLd={{ '@context': 'https://schema.org', '@type': 'Organization', name: 'FAF Sanitary Manufacturing PLC', url: window.location.origin }} />
      <section className="pub-hero" style={bg}>
        <div className="pub-container">
          <h1>{b ? tr(b.title, lang) : t('home.heroTitle')}</h1>
          <p>{b ? tr(b.subtitle, lang) || t('home.heroSub') : t('home.heroSub')}</p>
          <SmartLink to={(b && b.linkUrl) || '/products'} className="btn btn-primary">{t('home.browse')}</SmartLink>
        </div>
      </section>

      <Async loading={loading} error={error} reload={reload}>
        {data && (
          <>
            {data.categories.length > 0 && (
              <section className="pub-section"><div className="pub-container">
                <h2 className="title">{t('home.categories')}</h2>
                <div className="pub-grid">
                  {data.categories.map((c) => (
                    <Link key={c.id} to={`/products?category=${c.slug}`} className="pub-card">
                      {c.imageUrl ? <img src={c.imageUrl} alt="" loading="lazy" /> : <div className="pub-ph" aria-hidden="true">FAF</div>}
                      <div className="pub-card-body"><strong>{tr(c.name, lang)}</strong></div>
                    </Link>
                  ))}
                </div></div></section>
            )}
            {data.featured.length > 0 && (
              <section className="pub-section alt"><div className="pub-container">
                <h2 className="title">{t('home.featured')}</h2>
                <div className="pub-grid">{data.featured.map((p) => <ProductCard key={p.id} p={p} />)}</div>
              </div></section>
            )}
            <section className="pub-section"><div className="pub-container">
              <h2 className="title">{t('home.why')}</h2>
              <div className="pub-grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))' }}>
                {['f1', 'f2', 'f3'].map((k) => (<div key={k} className="pub-feature"><h3>{t(`home.${k}t`)}</h3><p>{t(`home.${k}d`)}</p></div>))}
              </div></div></section>
            {data.news.length > 0 && (
              <section className="pub-section alt"><div className="pub-container">
                <h2 className="title">{t('home.latestNews')}</h2>
                <div className="pub-grid">
                  {data.news.map((n) => (
                    <Link key={n.id} to={`/news/${n.slug}`} className="pub-card">
                      {n.coverUrl ? <img src={n.coverUrl} alt="" loading="lazy" /> : <div className="pub-ph" aria-hidden="true">FAF</div>}
                      <div className="pub-card-body"><span className="muted" style={{ fontSize: 12 }}>{fmtDate(n.publishedAt, lang)}</span><strong>{tr(n.title, lang)}</strong></div>
                    </Link>
                  ))}
                </div></div></section>
            )}
          </>
        )}
      </Async>

      <section className="pub-cta-band"><div className="pub-container">
        <h2>{t('home.ctaTitle')}</h2><p>{t('home.ctaText')}</p>
        <Link to="/become-a-distributor" className="btn">{t('nav.become')}</Link>
      </div></section>
    </>
  );
}