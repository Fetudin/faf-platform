import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../services/useApi';
import { tr, fmtDate } from '../../lib/tr';
import { DIVISIONS, divisionOf, isMugoCategory, visibleCategories, visibleProducts } from '../../config/catalog';
import { MUGO_MEDIA } from '../../config/media';
import Range from '../../components/public/Range';
import ImageReveal from '../../components/public/ImageReveal';
import Seo from '../../components/public/Seo';
import Async from '../../components/public/Async';
import ProductCard from '../../components/public/ProductCard';
import ProductShow from '../../components/public/ProductShow';
import '../../styles/showcase.css';
import SoapShowcase from '../../components/public/SoapShowcase';
import { Carousel, Reveal, SectionHead } from '../../components/public/motion';
import { CategoryTiles } from './Products';
import CountUp from '../../components/fx/AnimatedNumber';

export default function Home() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { data, loading, error, reload } = useApi('/public/home');
  const places = useApi('/public/distributors/locations');
  const categories = visibleCategories(data && data.categories);
  const featured = visibleProducts(data && data.featured);
  const mugoCat = categories.find(isMugoCategory);
  const mugo = useApi(mugoCat ? '/public/products' : null, mugoCat ? { category: mugoCat.slug, page: 1, limit: 8 } : undefined);

  // Only real figures from the API. Zero or missing values are hidden.
  const stats = [
    ['statCategories', categories.length],
    ['statDistributors', places.data && places.data.length],
  ].filter((s) => s[1] > 0);

  return (
    <>
      <Seo title={t('nav.home')} description={t('home.heroSub')} jsonLd={{ '@context': 'https://schema.org', '@type': 'Organization', name: 'FAF Sanitary Manufacturing PLC', url: window.location.origin }} />
      <ProductShow />

      <section className="lx-intro"><div className="pub-container">
        <Reveal><h2>{t('lux.introTitle')}</h2><p>{t('lux.introText')}</p></Reveal>
        {stats.length > 0 && (
          <div className="lx-stats">
            {stats.map(([key, value]) => <div key={key}><strong><CountUp value={value} /></strong><span>{t(`lux.${key}`)}</span></div>)}
          </div>
        )}
      </div></section>

      <Async loading={loading} error={error} reload={reload}>
        {data && (
          <>
            {DIVISIONS.map((d) => (
              <section key={d.key} className={`lx-section ${d.tone === 'mugo' ? 'mugo' : ''}`}><div className="pub-container">
                <SectionHead eyebrow={t(`lux.div.${d.key}.eyebrow`)} title={t(`lux.div.${d.key}.title`)} text={d.key === 'other' ? undefined : t(`lux.div.${d.key}.text`)} />
                <CategoryTiles division={d} categories={categories.filter((c) => divisionOf(c).key === d.key)} />
              </div></section>
            ))}

            <Range />

            <section className="lx-mugo"><div className="pub-container lx-split">
              <Reveal>
                <span className="lx-eyebrow">{t('lux.mugoEyebrow')}</span>
                <h2 className="lx-wordmark">MUGO</h2>
                <p>{t('lux.mugoText')}</p>
                <Link className="lx-btn gold" to={mugoCat ? `/products?category=${mugoCat.slug}` : '/contact?product=MUGO%20Soap'}>{mugoCat ? t('lux.mugoCta') : t('products.inquire')}</Link>
              </Reveal>
              <Reveal delay={0.15}>
                {MUGO_MEDIA.video ? <video className="lx-media" src={MUGO_MEDIA.video} poster={MUGO_MEDIA.poster || undefined} controls playsInline preload="none" /> : <SoapShowcase />}
              </Reveal>
            </div>
            {(mugo.data && mugo.data.length > 0) && <div className="pub-container"><Carousel>{mugo.data.map((p) => <ProductCard key={p.id} p={p} />)}</Carousel></div>}
            {MUGO_MEDIA.packaging.length > 0 && <div className="pub-container lx-packs">{MUGO_MEDIA.packaging.map((u) => <img key={u} src={u} alt="MUGO" loading="lazy" />)}</div>}
            </section>

            {featured.length > 0 && (
              <section className="lx-section alt"><div className="pub-container">
                <SectionHead title={t('home.featured')} />
                <Carousel>{featured.map((p, i) => <ProductCard key={p.id} p={p} index={i} />)}</Carousel>
              </div></section>
            )}

            <section className="lx-section why"><div className="pub-container">
              <SectionHead title={t('home.why')} />
              <div className="lx-values">
                {['f1', 'f2', 'f3'].map((k, i) => <Reveal key={k} delay={i * 0.1}><span>0{i + 1}</span><img src={`/renders/why-${i + 1}.png`} alt="" loading="lazy" /><h3>{t(`home.${k}t`)}</h3><p>{t(`home.${k}d`)}</p></Reveal>)}
              </div>
            </div></section>

            {data.news.length > 0 && (
              <section className="lx-section alt"><div className="pub-container">
                <SectionHead title={t('home.latestNews')} />
                <div className="lx-grid">
                  {data.news.map((n, i) => (
                    <Reveal key={n.id} delay={i * 0.08}>
                      <Link to={`/news/${n.slug}`} className="lx-card">
                        <div className="lx-card-media">{n.coverUrl ? <ImageReveal src={n.coverUrl} /> : <div className="lx-ph" aria-hidden="true">FAF</div>}</div>
                        <div className="lx-card-body"><span>{fmtDate(n.publishedAt, lang)}</span><strong>{tr(n.title, lang)}</strong></div>
                      </Link>
                    </Reveal>
                  ))}
                </div>
              </div></section>
            )}
          </>
        )}
      </Async>

      <section className="lx-cta"><Reveal className="pub-container">
        <h2>{t('home.ctaTitle')}</h2><p>{t('home.ctaText')}</p>
        <Link to="/become-a-distributor" className="lx-btn gold">{t('nav.become')}</Link>
      </Reveal></section>
    </>
  );
}
