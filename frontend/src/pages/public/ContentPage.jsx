import { useTranslation } from 'react-i18next';
import { useApi } from '../../services/useApi';
import { tr } from '../../lib/tr';
import Seo from '../../components/public/Seo';
import Async from '../../components/public/Async';
import Paragraphs from '../../components/public/Paragraphs';

export default function ContentPage({ slug }) {
  const { i18n } = useTranslation();
  const lang = i18n.language;
  const { data, loading, error, reload } = useApi(`/public/pages/${slug}`);
  return (
    <div className="pub-container pub-page">
      <Async loading={loading} error={error} reload={reload}>
        {data && (<>
          <Seo title={tr(data.title, lang)} description={tr(data.content, lang).slice(0, 160)} />
          <h1>{tr(data.title, lang)}</h1>
          <Paragraphs text={tr(data.content, lang)} />
        </>)}
      </Async>
    </div>
  );
}