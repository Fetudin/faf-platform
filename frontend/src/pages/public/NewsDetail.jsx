import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../services/useApi';
import { tr, fmtDate } from '../../lib/tr';
import Seo from '../../components/public/Seo';
import Async from '../../components/public/Async';
import Paragraphs from '../../components/public/Paragraphs';
import { PageHero } from '../../components/public/motion';

export default function NewsDetail() {
  const { slug } = useParams();
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { data, loading, error, reload } = useApi(`/public/news/${slug}`);
  return (
    <>
      <PageHero eyebrow={data ? fmtDate(data.publishedAt, lang) : t('news.title')} title={data ? tr(data.title, lang) : '\u00a0'} image={data && data.coverUrl} />
      <div className="pub-container lx-body narrow">
      <Link to="/news" className="lx-back">&larr; {t('news.title')}</Link>
      <Async loading={loading} error={error} reload={reload}>
        {data && (<>
          <Seo title={tr(data.title, lang)} description={tr(data.excerpt, lang)} image={data.coverUrl || undefined} />
          <Paragraphs text={tr(data.body, lang)} />
        </>)}
      </Async>
      </div>
    </>
  );
}