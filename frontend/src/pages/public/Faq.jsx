import { useTranslation } from 'react-i18next';
import { useApi } from '../../services/useApi';
import { tr } from '../../lib/tr';
import Seo from '../../components/public/Seo';
import Async from '../../components/public/Async';
import { PageHero } from '../../components/public/motion';

export default function Faq() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { data, loading, error, reload } = useApi('/public/faqs');
  const ld = data && { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: data.map((f) => ({ '@type': 'Question', name: tr(f.question, lang), acceptedAnswer: { '@type': 'Answer', text: tr(f.answer, lang) } })) };
  return (
    <>
      <Seo title={t('faq.title')} jsonLd={ld || undefined} />
      <PageHero eyebrow={t('lux.heroEyebrow')} title={t('faq.title')} />
      <div className="pub-container lx-body narrow">
      <Async loading={loading} error={error} reload={reload}>
        {data && data.length === 0 ? <p className="muted">{t('common.none')}</p> : (data || []).map((f) => (
          <details key={f.id} className="pub-faq"><summary>{tr(f.question, lang)}</summary><p>{tr(f.answer, lang)}</p></details>
        ))}
      </Async>
      </div>
    </>
  );
}