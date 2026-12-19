import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../services/useApi';
import { tr, fmtDate } from '../../lib/tr';
import Seo from '../../components/public/Seo';
import Async from '../../components/public/Async';
import Pagination from '../../components/common/Pagination';

export default function News() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [page, setPage] = useState(1);
  const { data, meta, loading, error, reload } = useApi('/public/news', { page, limit: 9 });
  return (
    <div className="pub-container pub-page">
      <Seo title={t('news.title')} />
      <h1>{t('news.title')}</h1>
      <Async loading={loading} error={error} reload={reload}>
        {data && data.length === 0 ? <p className="muted">{t('common.none')}</p> : (
          <div className="pub-grid">{(data || []).map((n) => (
            <Link key={n.id} to={`/news/${n.slug}`} className="pub-card">
              {n.coverUrl ? <img src={n.coverUrl} alt="" loading="lazy" /> : <div className="pub-ph" aria-hidden="true">FAF</div>}
              <div className="pub-card-body"><span className="muted" style={{ fontSize: 12 }}>{fmtDate(n.publishedAt, lang)}</span><strong>{tr(n.title, lang)}</strong><span className="muted">{tr(n.excerpt, lang)}</span></div>
            </Link>))}</div>
        )}
        <Pagination meta={meta} onPage={setPage} />
      </Async>
    </div>
  );
}