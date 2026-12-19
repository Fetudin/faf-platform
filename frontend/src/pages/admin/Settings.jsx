import { useEffect, useState } from 'react';
import { FiSave } from 'react-icons/fi';
import api, { errMsg } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/common/Toast';

const TEXT = [
  ['company.name', 'Company name'], ['company.email', 'Email'], ['company.phone', 'Phone (+251...)'],
  ['company.address', 'Address'], ['company.tin', 'TIN (tax number)'],
];

export default function Settings() {
  const { has } = useAuth();
  const toast = useToast();
  const canEdit = has('settings', 'EDIT');
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get('/settings').then((r) => {
      const s = r.data.data;
      const f = { vat: Math.round((s['finance.vat_rate'] != null ? s['finance.vat_rate'] : 0.15) * 10000) / 100,
        currency: s['finance.currency'] || 'ETB', calendar: s['i18n.calendar'] || 'gregorian' };
      TEXT.forEach(([k]) => { f[k] = s[k] || ''; });
      setForm(f);
    }).catch((e) => setError(errMsg(e)));
  }, []);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body = { 'finance.vat_rate': Number(form.vat) / 100, 'finance.currency': form.currency, 'i18n.calendar': form.calendar };
      TEXT.forEach(([k]) => { body[k] = form[k]; });
      await api.put('/settings', body);
      toast.success('Settings saved');
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  if (error) return <div className="card"><div className="form-error">{error}</div></div>;
  if (!form) return <div className="card muted">Loading...</div>;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <>
      <div className="page-head"><div><h1>Company Settings</h1><p className="muted" style={{ margin: 0 }}>Used on invoices, PDFs and the public website.</p></div></div>
      <form className="card" onSubmit={save} style={{ maxWidth: 720 }}>
        <h2>Company</h2>
        <div className="grid-2">
          {TEXT.map(([k, label]) => (
            <div className="field" key={k}><label htmlFor={k}>{label}</label><input id={k} className="input" value={form[k]} onChange={set(k)} disabled={!canEdit} /></div>
          ))}
        </div>
        <h2>Finance and locale</h2>
        <div className="grid-2">
          <div className="field"><label htmlFor="vat">VAT rate (%)</label><input id="vat" className="input" type="number" min="0" max="100" step="0.01" value={form.vat} onChange={set('vat')} disabled={!canEdit} /></div>
          <div className="field"><label htmlFor="cur">Currency</label><input id="cur" className="input" maxLength={3} value={form.currency} onChange={set('currency')} disabled={!canEdit} /></div>
          <div className="field"><label htmlFor="cal">Calendar</label>
            <select id="cal" className="input" value={form.calendar} onChange={set('calendar')} disabled={!canEdit}>
              <option value="gregorian">Gregorian</option><option value="ethiopian">Ethiopian</option>
            </select>
          </div>
        </div>
        {canEdit && <button className="btn btn-primary" disabled={saving}><FiSave /> {saving ? 'Saving...' : 'Save settings'}</button>}
      </form>
    </>
  );
}