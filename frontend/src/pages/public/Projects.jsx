import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../services/useApi';
import { tr } from '../../lib/tr';
import Seo from '../../components/public/Seo';
import Async from '../../components/public/Async';
import Modal from '../../components/common/Modal';
import { PageHero } from '../../components/public/motion';

export default function Projects() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { data, loading, error, reload } = useApi('/public/gallery');
  const [cat, setCat] = useState('');
  const [view, setView] = useState(null);
  const cats = [...new Set((data || []).map((g) => g.category).filter(Boolean))];
  const items = (data || []).filter((g) => !cat || g.category === cat);
  return (
    <>
      <Seo title={t('projects.title')} />
      <PageHero eyebrow={t('lux.heroEyebrow')} title={t('projects.title')} image={data && data[0] && data[0].imageUrl} />
      <div className="pub-container lx-body">
      {cats.length > 0 && <div className="lx-chips"><button className={`pub-chip ${!cat ? 'on' : ''}`} onClick={() => setCat('')}>{t('common.all')}</button>{cats.map((c) => <button key={c} className={`pub-chip ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{c}</button>)}</div>}
      <Async loading={loading} error={error} reload={reload}>
        {items.length === 0 ? <p className="muted">{t('common.none')}</p> : (
          <div className="lx-masonry">{items.map((g) => (
            <button key={g.id} className="lx-shot" onClick={() => setView(g)}><img src={g.imageUrl} alt={tr(g.title, lang)} loading="lazy" />{tr(g.title, lang) && <span>{tr(g.title, lang)}</span>}</button>
          ))}</div>
        )}
      </Async>
      {view && <Modal title={tr(view.title, lang) || t('projects.title')} wide onClose={() => setView(null)}><img src={view.imageUrl} alt="" style={{ width: '100%', borderRadius: 8 }} /></Modal>}
      </div>
    </>
  );
}