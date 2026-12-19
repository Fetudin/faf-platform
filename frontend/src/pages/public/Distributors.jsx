import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../services/useApi';
import Seo from '../../components/public/Seo';
import Async from '../../components/public/Async';
import LocationMap from '../../components/public/LocationMap';

export default function Distributors() {
  const { t } = useTranslation();
  const { data, loading, error, reload } = useApi('/public/distributors/locations');
  const points = (data || []).map((d) => ({ lat: d.latitude, lng: d.longitude, title: d.name, text: [d.city, d.address].filter(Boolean).join(', ') }));
  return (
    <div className="pub-container pub-page">
      <Seo title={t('distributors.title')} description={t('distributors.sub')} />
      <h1>{t('distributors.title')}</h1><p className="muted">{t('distributors.sub')}</p>
      <Async loading={loading} error={error} reload={reload}>
        {data && data.length === 0 ? <p>{t('distributors.none')}</p> : (<>
          <LocationMap points={points} />
          <div className="pub-grid" style={{ marginTop: 20 }}>{(data || []).map((d) => (
            <div key={d.id} className="pub-feature"><h3>{d.name}</h3><p>{[d.city, d.region].filter(Boolean).join(', ')}<br />{d.address}</p>{d.phone && <a href={`tel:${d.phone}`}>{d.phone}</a>}</div>
          ))}</div>
        </>)}
      </Async>
      <p style={{ marginTop: 24 }}><Link className="btn btn-primary" to="/become-a-distributor">{t('nav.become')}</Link></p>
    </div>
  );
}