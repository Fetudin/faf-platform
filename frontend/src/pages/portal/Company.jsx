import { useEffect, useState } from 'react';
import api, { errMsg } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/common/Toast';
import GlassCard from '../../components/fx/GlassCard';
import { etb } from '../../components/portal/ui';
import '../../styles/dashboard-theme.css';
import '../../styles/portal.css';

export default function PortalCompany() {
  const { has } = useAuth();
  const toast = useToast();
  const [p, setP] = useState(null);
  const [f, setF] = useState(null);
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const canEdit = has('portal', 'EDIT');

  useEffect(() => {
    api.get('/portal/profile')
      .then((r) => { setP(r.data.data); setF({ contactName: r.data.data.contactName || '', phone: r.data.data.phone || '', address: r.data.data.address || '', city: r.data.data.city || '' }); })
      .catch((e) => setErr(errMsg(e)));
  }, []);

  if (err) return <div className="card"><p>{err}</p></div>;
  if (!p || !f) return <div className="px"><p className="muted">Loading...</p></div>;

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault();
    const body = {};
    Object.entries(f).forEach(([k, v]) => { if (String(v).trim()) body[k] = String(v).trim(); });
    if (!Object.keys(body).length) return toast.error('Nothing to save');
    setSaving(true);
    try { await api.patch('/portal/profile', body); toast.success('Saved'); } catch (er) { toast.error(errMsg(er)); } finally { setSaving(false); }
  };

  const fixed = [
    ['Company', p.name], ['Account code', p.code], ['TIN', p.tin || '-'], ['Email', p.email || '-'],
    ['Region', p.region || '-'], ['Price tier', p.tier || 'Standard'], ['Credit limit', p.creditLimit > 0 ? etb(p.creditLimit) : 'No limit'],
  ];

  return (
    <div className="px">
      <div className="px-head"><h1 className="fx-title">Company <span className="fx-glow">profile</span></h1><div className="fx-sub">To change the company name, TIN, tier or credit limit, please contact FAF.</div></div>
      <div className="fx-grid">
        <GlassCard className="c6" tilt={false}>
          <div className="fx-label">Account details</div>
          {fixed.map(([k, v]) => <div key={k} className="px-row"><small>{k}</small><strong>{v}</strong></div>)}
        </GlassCard>
        <GlassCard className="c6" tilt={false} delay={0.1}>
          <div className="fx-label">Contact details you can change</div>
          <form onSubmit={save} style={{ marginTop: 12 }}>
            <div className="field"><label htmlFor="cc">Contact person</label><input id="cc" className="input" value={f.contactName} onChange={set('contactName')} disabled={!canEdit} /></div>
            <div className="field"><label htmlFor="cp">Phone</label><input id="cp" className="input" value={f.phone} onChange={set('phone')} placeholder="+251 9XX XXX XXX" disabled={!canEdit} /></div>
            <div className="field"><label htmlFor="cci">City</label><input id="cci" className="input" value={f.city} onChange={set('city')} disabled={!canEdit} /></div>
            <div className="field"><label htmlFor="ca">Address</label><input id="ca" className="input" value={f.address} onChange={set('address')} disabled={!canEdit} /></div>
            {canEdit && <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save changes'}</button>}
          </form>
        </GlassCard>
      </div>
    </div>
  );
}