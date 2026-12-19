import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import api, { errMsg } from '../../services/api';
import { uploadFile } from '../../services/upload';
import { getCaptchaToken } from '../../services/captcha';

// fields: [{ name, label, type: text|email|tel|textarea|cv, required, half }]
export default function PublicForm({ fields, endpoint, extra, initial, submitLabel }) {
  const { t } = useTranslation();
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.name, (initial && initial[f.name]) || ''])));
  const [hp, setHp] = useState('');
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const set = (k, v) => setValues((s) => ({ ...s, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    for (const f of fields) if (f.type === 'cv' && f.required && !values[f.name]) return setError(t('form.cvRequired'));
    setBusy(true);
    try {
      const body = { ...extra, website: hp };
      fields.forEach((f) => { if (values[f.name] !== '') body[f.name] = values[f.name]; });
      const token = await getCaptchaToken('submit');
      if (token) body.captchaToken = token;
      await api.post(endpoint, body);
      setDone(true);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const pickCv = async (name, e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUp(true); setError('');
    try { set(name, await uploadFile(file, 'document', true)); }
    catch (err) { setError(errMsg(err)); set(name, ''); }
    finally { setUp(false); }
  };

  if (done) return <div className="form-ok" role="status">{t('form.thanks')}</div>;
  return (
    <form onSubmit={submit} noValidate={false}>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="hp" aria-hidden="true"><label>Website<input tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} /></label></div>
      <div className="form-grid">
        {fields.map((f) => (
          <div key={f.name} className={`field ${f.half ? '' : 'full'}`}>
            <label htmlFor={`pf-${f.name}`}>{f.label}{f.required ? ' *' : ''}</label>
            {f.type === 'textarea' ? (
              <textarea id={`pf-${f.name}`} className="input" rows={f.rows || 5} required={f.required} value={values[f.name]} onChange={(e) => set(f.name, e.target.value)} />
            ) : f.type === 'cv' ? (
              <>
                <input id={`pf-${f.name}`} type="file" accept=".pdf,.doc,.docx" onChange={(e) => pickCv(f.name, e)} />
                <span className="hint">{up ? t('form.uploading') : values[f.name] ? t('form.uploaded') : ''}</span>
              </>
            ) : (
              <input id={`pf-${f.name}`} className="input" type={f.type || 'text'} required={f.required} value={values[f.name]} onChange={(e) => set(f.name, e.target.value)} />
            )}
          </div>
        ))}
      </div>
      <button className="btn btn-primary" disabled={busy || up}>{busy ? t('form.sending') : submitLabel || t('form.send')}</button>
    </form>
  );
}