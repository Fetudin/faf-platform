import { useCallback, useEffect, useState } from 'react';
import { FiEye, FiPlus } from 'react-icons/fi';
import api, { errMsg } from '../../services/api';
import { useToast } from '../../components/common/Toast';
import Modal from '../../components/common/Modal';
import Pagination from '../../components/common/Pagination';
import TableState from '../../components/common/TableState';
import { fd, pretty, Pill, Thread } from '../../components/portal/ui';
import '../../styles/dashboard-theme.css';
import '../../styles/portal.css';

const TYPES = [
  ['NEW_ORDER', 'New order help'], ['PRICE_QUOTE', 'Price quote'], ['SAMPLE', 'Product sample'],
  ['RETURN', 'Return'], ['COMPLAINT', 'Complaint'], ['SUPPORT', 'General support'],
];

function Detail({ id, onClose, onChanged }) {
  const toast = useToast();
  const [r, setR] = useState(null);
  const [err, setErr] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { api.get(`/portal/requests/${id}`).then((x) => setR(x.data.data)).catch((e) => setErr(errMsg(e))); }, [id]);
  useEffect(() => { load(); }, [load]);

  const send = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await api.post(`/portal/requests/${id}/messages`, { body: text.trim() }); setText(''); load(); onChanged(); }
    catch (er) { toast.error(errMsg(er)); } finally { setBusy(false); }
  };

  if (err) return <Modal title="Request" onClose={onClose}><p>{err}</p></Modal>;
  if (!r) return <Modal title="Request" onClose={onClose}><p className="muted">Loading...</p></Modal>;
  return (
    <Modal title={`${r.number}: ${r.subject}`} wide onClose={onClose}>
      <div className="px" style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <Pill s={r.status} /><span className="muted">{pretty(r.type)} &middot; opened {fd(r.createdAt)}</span>
      </div>
      <div className="px"><Thread first={r.first} messages={r.messages} mine="distributor" /></div>
      {r.status !== 'CLOSED' ? (
        <form onSubmit={send} style={{ marginTop: 14 }}>
          <div className="field"><label htmlFor="rm">Write a reply</label>
            <textarea id="rm" className="input" rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={3000} required /></div>
          <button className="btn btn-primary" disabled={busy || !text.trim()}>{busy ? 'Sending...' : 'Send reply'}</button>
        </form>
      ) : <p className="hint">This request is closed. Open a new one if you need more help.</p>}
    </Modal>
  );
}

export default function PortalRequests() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);
  const [form, setForm] = useState(null);
  const [orders, setOrders] = useState([]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const r = await api.get('/portal/requests', { params: { page, limit: 15 } });
      setRows(r.data.data); setMeta(r.data.meta);
    } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
  }, [page]);
  useEffect(() => { load(); }, [load]);

  const startNew = () => {
    setForm({ type: 'SUPPORT', subject: '', body: '', orderId: '' });
    api.get('/portal/orders', { params: { limit: 50 } }).then((r) => setOrders(r.data.data || [])).catch(() => {});
  };
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await api.post('/portal/requests', {
        type: form.type, subject: form.subject.trim(), body: form.body.trim(), ...(form.orderId ? { orderId: form.orderId } : {}),
      });
      toast.success(`Request ${r.data.data.number} sent`);
      setForm(null); load();
    } catch (er) { toast.error(errMsg(er)); } finally { setSaving(false); }
  };

  return (
    <div className="px">
      <div className="px-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
        <div><h1 className="fx-title">My <span className="fx-glow">requests</span></h1><div className="fx-sub">Quotes, samples, returns, complaints and support.</div></div>
        <button className="btn btn-primary" onClick={startNew}><FiPlus /> New request</button>
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Request</th><th>Type</th><th>Subject</th><th>Messages</th><th>Updated</th><th>Status</th><th /></tr></thead>
            <tbody>
              {loading || error || !rows.length ? (
                <TableState cols={7} loading={loading} error={error} onRetry={load} emptyText="No requests yet. Click New request." />
              ) : rows.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.number}</strong></td><td>{pretty(r.type)}</td><td>{r.subject}</td><td>{r.messages}</td>
                  <td className="muted">{fd(r.updatedAt)}</td><td><Pill s={r.status} /></td>
                  <td><button className="btn btn-sm" title="Open" onClick={() => setOpen(r.id)}><FiEye /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination meta={meta} onPage={setPage} />
      </div>

      {open && <Detail id={open} onClose={() => setOpen(null)} onChanged={load} />}
      {form && (
        <Modal title="New request" onClose={() => setForm(null)}
          footer={<><button className="btn" onClick={() => setForm(null)}>Cancel</button><button className="btn btn-primary" form="rq-form" disabled={saving}>{saving ? 'Sending...' : 'Send request'}</button></>}>
          <form id="rq-form" onSubmit={submit}>
            <div className="grid-2">
              <div className="field"><label htmlFor="rt">Type</label>
                <select id="rt" className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                  {TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select></div>
              <div className="field"><label htmlFor="ro">Related order (optional)</label>
                <select id="ro" className="input" value={form.orderId} onChange={(e) => setForm({ ...form, orderId: e.target.value })}>
                  <option value="">None</option>
                  {orders.map((o) => <option key={o.id} value={o.id}>{o.number}</option>)}
                </select></div>
            </div>
            <div className="field"><label htmlFor="rs">Subject</label><input id="rs" className="input" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} maxLength={150} required /></div>
            <div className="field"><label htmlFor="rb">Details</label><textarea id="rb" className="input" rows={5} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} maxLength={3000} required /></div>
          </form>
        </Modal>
      )}
    </div>
  );
}