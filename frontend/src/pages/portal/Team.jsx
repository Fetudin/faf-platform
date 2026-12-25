import { useCallback, useEffect, useState } from 'react';
import { FiPlus } from 'react-icons/fi';
import api, { errMsg } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/common/Toast';
import Modal from '../../components/common/Modal';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import { fd } from '../../components/portal/ui';
import '../../styles/dashboard-theme.css';
import '../../styles/portal.css';

export default function PortalTeam() {
  const { has } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [max, setMax] = useState(10);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const canAdd = has('portal', 'CREATE');
  const canEdit = has('portal', 'EDIT');

  const load = useCallback(async () => {
    setLoading(true); setErr('');
    try {
      const r = await api.get('/portal/team');
      setRows(r.data.data); setMax((r.data.meta && r.data.meta.max) || 10);
    } catch (e) { setErr(errMsg(e)); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const add = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/portal/team', { fullName: form.fullName.trim(), email: form.email.trim(), password: form.password });
      toast.success('Team member added. Share the email and password with them.');
      setForm(null); load();
    } catch (er) { toast.error(errMsg(er)); } finally { setSaving(false); }
  };

  const toggle = async (u) => {
    setBusy(true);
    try { await api.post(`/portal/team/${u.id}/toggle-active`); toast.success(u.isActive ? 'Access disabled' : 'Access enabled'); setConfirm(null); load(); }
    catch (er) { toast.error(errMsg(er)); setConfirm(null); } finally { setBusy(false); }
  };

  return (
    <div className="px">
      <div className="px-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
        <div><h1 className="fx-title">Your <span className="fx-glow">team</span></h1><div className="fx-sub">People in your company who can use this portal ({rows.length} of {max}).</div></div>
        {canAdd && rows.length < max && <button className="btn btn-primary" onClick={() => setForm({ fullName: '', email: '', password: '' })}><FiPlus /> Add team member</button>}
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        {err && <p>{err}</p>}
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Name</th><th>Email</th><th>Last login</th><th>Status</th><th /></tr></thead>
            <tbody>
              {loading && <tr><td colSpan={5} className="state-cell">Loading...</td></tr>}
              {!loading && rows.map((u) => (
                <tr key={u.id}>
                  <td><strong>{u.fullName}</strong>{u.you && <span className="badge blue" style={{ marginLeft: 8 }}>You</span>}</td>
                  <td>{u.email}</td>
                  <td className="muted">{u.lastLoginAt ? fd(u.lastLoginAt) : 'Never'}</td>
                  <td><span className={`badge ${u.isActive ? 'green' : 'red'}`}>{u.isActive ? 'Active' : 'Disabled'}</span></td>
                  <td>{canEdit && !u.you && <button className="btn btn-sm" onClick={() => (u.isActive ? setConfirm(u) : toggle(u))}>{u.isActive ? 'Disable' : 'Enable'}</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="hint">Everyone on the team sees the same orders, invoices and requests of your company.</p>
      </div>

      {form && (
        <Modal title="Add team member" onClose={() => setForm(null)}
          footer={<><button className="btn" onClick={() => setForm(null)}>Cancel</button><button className="btn btn-primary" form="tm-form" disabled={saving}>{saving ? 'Saving...' : 'Add'}</button></>}>
          <form id="tm-form" onSubmit={add}>
            <div className="field"><label htmlFor="tf">Full name</label><input id="tf" className="input" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required /></div>
            <div className="field"><label htmlFor="te">Email (they log in with this)</label><input id="te" className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></div>
            <div className="field"><label htmlFor="tp">Temporary password</label><input id="tp" className="input" type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /><span className="hint">8+ characters with upper case, lower case and a number. Ask them to change it after the first login.</span></div>
          </form>
        </Modal>
      )}
      {confirm && <ConfirmDialog danger title="Disable access" message={`Disable ${confirm.fullName}? They will not be able to log in until you enable them again.`} confirmText="Disable" busy={busy} onConfirm={() => toggle(confirm)} onCancel={() => setConfirm(null)} />}
    </div>
  );
}