import { useTranslation } from 'react-i18next';
import { useApi } from '../../services/useApi';
import { tr } from '../../lib/tr';
import Seo from '../../components/public/Seo';
import Async from '../../components/public/Async';
import Paragraphs from '../../components/public/Paragraphs';
import { PageHero, Reveal } from '../../components/public/motion';

export default function ContentPage({ slug }) {
  const { i18n } = useTranslation();
  const lang = i18n.language;
  const { data, loading, error, reload } = useApi(`/public/pages/${slug}`);
  return (
    <>
      {data && <Seo title={tr(data.title, lang)} description={tr(data.content, lang).slice(0, 160)} />}
      <PageHero eyebrow="FAF Sanitary Manufacturing PLC" title={data ? tr(data.title, lang) : '\u00a0'} />
      <div className="pub-container lx-body narrow">
        <Async loading={loading} error={error} reload={reload}>
          {data && <Reveal><Paragraphs text={tr(data.content, lang)} /></Reveal>}
        </Async>
      </div>
    </>
  );
}
