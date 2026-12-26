import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../services/useApi';
import { tr, fmtDate } from '../../lib/tr';
import Seo from '../../components/public/Seo';
import Async from '../../components/public/Async';
import Paragraphs from '../../components/public/Paragraphs';
import PublicForm from '../../components/public/PublicForm';
import { PageHero } from '../../components/public/motion';

export default function JobDetail() {
  const { slug } = useParams();
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { data: job, loading, error, reload } = useApi(`/public/jobs/${slug}`);
  const fields = [
    { name: 'fullName', label: t('form.name'), required: true, half: true },
    { name: 'email', label: t('form.email'), type: 'email', required: true, half: true },
    { name: 'phone', label: t('form.phone'), type: 'tel', required: true, half: true },
    { name: 'cvUrl', label: t('form.cv'), type: 'cv', required: true },
    { name: 'coverLetter', label: t('form.cover'), type: 'textarea' },
  ];
  return (
    <>
      <PageHero eyebrow={t('careers.title')} title={job ? tr(job.title, lang) : '\u00a0'} />
      <div className="pub-container lx-body narrow">
      <Link to="/careers" className="lx-back">&larr; {t('careers.title')}</Link>
      <Async loading={loading} error={error} reload={reload}>
        {job && (<>
          <Seo title={tr(job.title, lang)} description={tr(job.description, lang).slice(0, 160)} />
          <p className="muted">{[job.department, job.location, t(`careers.types.${job.employmentType}`), job.deadline && `${t('careers.deadline')}: ${fmtDate(job.deadline, lang)}`].filter(Boolean).join(' · ')}</p>
          <Paragraphs text={tr(job.description, lang)} />
          <div className="card" style={{ marginTop: 24 }}><h2>{t('careers.apply')}</h2>
            <PublicForm fields={fields} endpoint="/public/job-applications" extra={{ jobId: job.id }} submitLabel={t('careers.apply')} /></div>
        </>)}
      </Async>
      </div>
    </>
  );
}