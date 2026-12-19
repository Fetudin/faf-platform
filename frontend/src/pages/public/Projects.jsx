import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../services/useApi';
import { tr } from '../../lib/tr';
import Seo from '../../components/public/Seo';
import Async from '../../components/public/Async';
import Modal from '../../components/common/Modal';

export default function Projects() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { data, loading, error, reload } = useApi('/public/gallery');
  const [cat, setCat] = useState('');
  const [view, setView] = useState(null);
  const cats = [...new Set((data || []).map((g) => g.category).filter(Boolean))];
  const items = (data || []).filter((g) => !cat || g.category === cat);
  return (
    <div className="pub-container pub-page">
      <Seo title={t('projects.title')} />
      <h1>{t('projects.title')}</h1>
      {cats.length > 0 && <div className="pub-chips"><button className={`pub-chip ${!cat ? 'on' : ''}`} onClick={() => setCat('')}>{t('common.all')}</button>{cats.map((c) => <button key={c} className={`pub-chip ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{c}</button>)}</div>}
      <Async loading={loading} error={error} reload={reload}>
        {items.length === 0 ? <p className="muted">{t('common.none')}</p> : (
          <div className="pub-grid">{items.map((g) => (
            <button key={g.id} className="pub-card pub-btn-card" onClick={() => setView(g)}><img src={g.imageUrl} alt={tr(g.title, lang)} loading="lazy" />{tr(g.title, lang) && <div className="pub-card-body">{tr(g.title, lang)}</div>}</button>
          ))}</div>
        )}
      </Async>
      {view && <Modal title={tr(view.title, lang) || t('projects.title')} wide onClose={() => setView(null)}><img src={view.imageUrl} alt="" style={{ width: '100%', borderRadius: 8 }} /></Modal>}
    </div>
  );
}