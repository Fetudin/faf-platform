import { useEffect, useRef, useState } from 'react';
import { FiSave, FiUpload } from 'react-icons/fi';
import api, { errMsg } from '../../../services/api';
import { uploadFile } from '../../../services/upload';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../components/common/Toast';

const FIELDS = [
  ['site.tagline_en', 'Tagline (English)'], ['site.tagline_am', 'Tagline (አማርኛ)'],
  ['site.whatsapp', 'WhatsApp number', 'Digits with country code, e.g. 251911223344'], ['site.telegram', 'Telegram username', 'Without @'],
  ['site.facebook', 'Facebook page link'], ['site.linkedin', 'LinkedIn link'], ['site.instagram', 'Instagram link'],
  ['site.hours_en', 'Working hours (English)'], ['site.hours_am', 'Working hours (አማርኛ)'],
  ['site.map_lat', 'Map latitude', 'e.g. 9.0300'], ['site.map_lng', 'Map longitude', 'e.g. 38.7400'],
];

export default function SiteSettings() {
  const { has } = useAuth();
  const toast = useToast();
  const canEdit = has('cms', 'EDIT');
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [up, setUp] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    api.get('/cms/site-settings').then((r) => {
      const f = {};
      [...FIELDS.map((x) => x[0]), 'site.catalog_url'].forEach((k) => { f[k] = r.data.data[k] || ''; });
      setForm(f);
    }).catch((e) => setError(errMsg(e)));
  }, []);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try { await api.put('/cms/site-settings', form); toast.success('Site settings saved'); }
    catch (err) { toast.error(errMsg(err)); } finally { setSaving(false); }
  };
  const pickCatalog = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setUp(true);
    try { setForm((f) => ({ ...f, 'site.catalog_url': '' })); const url = await uploadFile(file, 'document'); setForm((f) => ({ ...f, 'site.catalog_url': url })); toast.success('Uploaded. Click Save to publish it.'); }
    catch (err) { toast.error(errMsg(err)); } finally { setUp(false); }
  };

  if (error) return <div className="card"><div className="form-error">{error}</div></div>;
  if (!form) return <div className="card muted">Loading...</div>;

  return (
    <>
      <div className="page-head"><div><h1>Site settings</h1><p className="muted" style={{ margin: 0 }}>Contact buttons, social links, catalog file and map position for the public website.</p></div></div>
      <form className="card" onSubmit={save} style={{ maxWidth: 760 }}>
        <div className="form-grid">
          {FIELDS.map(([k, label, hint]) => (
            <div className="field" key={k}><label htmlFor={k}>{label}</label>
              <input id={k} className="input" value={form[k]} disabled={!canEdit} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
              {hint && <span className="hint">{hint}</span>}</div>
          ))}
          <div className="field full"><label>Product catalog (PDF)</label>
            <div className="upload-box">
              <input ref={fileRef} type="file" accept=".pdf" hidden onChange={pickCatalog} />
              {canEdit && <button type="button" className="btn btn-sm" disabled={up} onClick={() => fileRef.current.click()}><FiUpload /> {up ? 'Uploading...' : 'Upload PDF'}</button>}
              {form['site.catalog_url'] ? <a href={form['site.catalog_url']} target="_blank" rel="noreferrer">Current catalog file</a> : <span className="muted">No catalog uploaded</span>}
            </div></div>
        </div>
        {canEdit && <button className="btn btn-primary" disabled={saving}><FiSave /> {saving ? 'Saving...' : 'Save'}</button>}
      </form>
    </>
  );
}