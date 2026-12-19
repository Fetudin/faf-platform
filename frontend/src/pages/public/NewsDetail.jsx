import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../services/useApi';
import { tr, fmtDate } from '../../lib/tr';
import Seo from '../../components/public/Seo';
import Async from '../../components/public/Async';
import Paragraphs from '../../components/public/Paragraphs';

export default function NewsDetail() {
  const { slug } = useParams();
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { data, loading, error, reload } = useApi(`/public/news/${slug}`);
  return (
    <div className="pub-container pub-page" style={{ maxWidth: 800 }}>
      <Link to="/news" className="muted">&larr; {t('news.title')}</Link>
      <Async loading={loading} error={error} reload={reload}>
        {data && (<>
          <Seo title={tr(data.title, lang)} description={tr(data.excerpt, lang)} image={data.coverUrl || undefined} />
          <h1 style={{ marginTop: 12 }}>{tr(data.title, lang)}</h1>
          <p className="muted">{fmtDate(data.publishedAt, lang)}</p>
          {data.coverUrl && <img src={data.coverUrl} alt="" style={{ width: '100%', borderRadius: 10, marginBottom: 16 }} />}
          <Paragraphs text={tr(data.body, lang)} />
        </>)}
      </Async>
    </div>
  );
}