import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../services/useApi';
import { tr, fmtDate } from '../../lib/tr';
import ImageReveal from '../../components/public/ImageReveal';
import Seo from '../../components/public/Seo';
import Async from '../../components/public/Async';
import Pagination from '../../components/common/Pagination';
import { PageHero } from '../../components/public/motion';

export default function News() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [page, setPage] = useState(1);
  const { data, meta, loading, error, reload } = useApi('/public/news', { page, limit: 9 });
  return (
    <>
      <Seo title={t('news.title')} />
      <PageHero eyebrow={t('lux.heroEyebrow')} title={t('news.title')} />
      <div className="pub-container lx-body">
      <Async loading={loading} error={error} reload={reload}>
        {data && data.length === 0 ? <p className="muted">{t('common.none')}</p> : (
          <div className="lx-grid wide">{(data || []).map((n) => (
            <Link key={n.id} to={`/news/${n.slug}`} className="lx-card">
              <div className="lx-card-media">{n.coverUrl ? <ImageReveal src={n.coverUrl} /> : <div className="lx-ph" aria-hidden="true">FAF</div>}</div>
              <div className="lx-card-body"><span>{fmtDate(n.publishedAt, lang)}</span><strong>{tr(n.title, lang)}</strong><small>{tr(n.excerpt, lang)}</small></div>
            </Link>))}</div>
        )}
        <Pagination meta={meta} onPage={setPage} />
      </Async>
      </div>
    </>
  );
}