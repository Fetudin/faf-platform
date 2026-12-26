import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../services/useApi';
import Seo from '../../components/public/Seo';
import Async from '../../components/public/Async';
import LocationMap from '../../components/public/LocationMap';
import { PageHero } from '../../components/public/motion';

export default function Distributors() {
  const { t } = useTranslation();
  const { data, loading, error, reload } = useApi('/public/distributors/locations');
  const points = (data || []).map((d) => ({ lat: d.latitude, lng: d.longitude, title: d.name, text: [d.city, d.address].filter(Boolean).join(', ') }));
  return (
    <>
      <Seo title={t('distributors.title')} description={t('distributors.sub')} />
      <PageHero eyebrow={t('lux.heroEyebrow')} title={t('distributors.title')} text={t('distributors.sub')} />
      <div className="pub-container lx-body">
      <Async loading={loading} error={error} reload={reload}>
        {data && data.length === 0 ? <p>{t('distributors.none')}</p> : (<>
          <LocationMap points={points} />
          <div className="pub-grid" style={{ marginTop: 20 }}>{(data || []).map((d) => (
            <div key={d.id} className="pub-feature"><h3>{d.name}</h3><p>{[d.city, d.region].filter(Boolean).join(', ')}<br />{d.address}</p>{d.phone && <a href={`tel:${d.phone}`}>{d.phone}</a>}</div>
          ))}</div>
        </>)}
      </Async>
      <p style={{ marginTop: 24 }}><Link className="lx-btn gold" to="/become-a-distributor">{t('nav.become')}</Link></p>
      </div>
    </>
  );
}