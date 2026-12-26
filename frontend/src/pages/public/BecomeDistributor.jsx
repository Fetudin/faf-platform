import { useTranslation } from 'react-i18next';
import Seo from '../../components/public/Seo';
import PublicForm from '../../components/public/PublicForm';
import { PageHero } from '../../components/public/motion';

export default function BecomeDistributor() {
  const { t } = useTranslation();
  const fields = [
    { name: 'companyName', label: t('form.company'), required: true, half: true },
    { name: 'contactName', label: t('form.contactPerson'), required: true, half: true },
    { name: 'email', label: t('form.email'), type: 'email', required: true, half: true },
    { name: 'phone', label: t('form.phone'), type: 'tel', required: true, half: true },
    { name: 'tin', label: t('form.tin'), half: true }, { name: 'region', label: t('form.region'), half: true },
    { name: 'message', label: t('form.about'), type: 'textarea' },
  ];
  return (
    <>
      <Seo title={t('become.title')} description={t('become.sub')} />
      <PageHero eyebrow={t('lux.heroEyebrow')} title={t('become.title')} text={t('become.sub')} />
      <div className="pub-container lx-body narrow">
      <div className="card"><PublicForm fields={fields} endpoint="/public/distributor-applications" /></div>
      </div>
    </>
  );
}