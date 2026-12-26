import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../services/useApi';
import { tr, fmtDate } from '../../lib/tr';
import Seo from '../../components/public/Seo';
import Async from '../../components/public/Async';
import { PageHero } from '../../components/public/motion';

export default function Careers() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { data, loading, error, reload } = useApi('/public/jobs');
  return (
    <>
      <Seo title={t('careers.title')} description={t('careers.sub')} />
      <PageHero eyebrow={t('lux.heroEyebrow')} title={t('careers.title')} text={t('careers.sub')} />
      <div className="pub-container lx-body narrow">
      <Async loading={loading} error={error} reload={reload}>
        {data && data.length === 0 ? <p>{t('careers.none')}</p> : (data || []).map((j) => (
          <Link key={j.id} to={`/careers/${j.slug}`} className="pub-row">
            <div><strong>{tr(j.title, lang)}</strong><br /><span className="muted">{[j.department, j.location, t(`careers.types.${j.employmentType}`)].filter(Boolean).join(' · ')}</span></div>
            {j.deadline && <span className="muted">{t('careers.deadline')}: {fmtDate(j.deadline, lang)}</span>}
          </Link>
        ))}
      </Async>
      </div>
    </>
  );
}