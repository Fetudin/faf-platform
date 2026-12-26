import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useSite } from '../../context/SiteContext';
import Seo from '../../components/public/Seo';
import PublicForm from '../../components/public/PublicForm';
import LocationMap from '../../components/public/LocationMap';
import { PageHero } from '../../components/public/motion';

export default function Contact() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const site = useSite();
  const [sp] = useSearchParams();
  const product = sp.get('product');
  const lat = Number(site['site.map_lat']) || 9.03;
  const lng = Number(site['site.map_lng']) || 38.74;
  const fields = [
    { name: 'name', label: t('form.name'), required: true, half: true },
    { name: 'email', label: t('form.email'), type: 'email', required: true, half: true },
    { name: 'phone', label: t('form.phone'), type: 'tel', half: true },
    { name: 'subject', label: t('form.subject'), half: true },
    { name: 'message', label: t('form.message'), type: 'textarea', required: true },
  ];
  return (
    <>
      <Seo title={t('contact.title')} />
      <PageHero eyebrow="FAF Sanitary Manufacturing PLC" title={t('contact.title')} />
      <div className="pub-container lx-body">
      <div className="pub-split">
        <div className="card">
          <h2>{t('contact.write')}</h2>
          <PublicForm key={product || 'x'} fields={fields} endpoint="/public/contact" initial={product ? { subject: product } : undefined} />
        </div>
        <div>
          <div className="pub-feature" style={{ marginBottom: 16 }}>
            {site['company.address'] && <p><strong>{t('contact.address')}:</strong> {site['company.address']}</p>}
            {site['company.phone'] && <p><strong>{t('contact.phone')}:</strong> <a href={`tel:${site['company.phone']}`}>{site['company.phone']}</a></p>}
            {site['company.email'] && <p><strong>{t('contact.email')}:</strong> <a href={`mailto:${site['company.email']}`}>{site['company.email']}</a></p>}
            {(site[`site.hours_${lang}`] || site['site.hours_en']) && <p><strong>{t('contact.hours')}:</strong> {site[`site.hours_${lang}`] || site['site.hours_en']}</p>}
          </div>
          <LocationMap points={[{ lat, lng, title: site['company.name'] || 'FAF', text: site['company.address'] || '' }]} zoom={15} height={300} />
        </div>
      </div>
      </div>
    </>
  );
}
