import { useCallback, useEffect, useState } from 'react';
import { FiEye, FiSearch } from 'react-icons/fi';
import api, { errMsg } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/common/Toast';
import Modal from '../../components/common/Modal';
import Pagination from '../../components/common/Pagination';
import TableState from '../../components/common/TableState';
import { fd, pretty, Pill, Thread } from '../../components/portal/ui';
import '../../styles/portal.css';

function Detail({ id, can, onClose, onChanged }) {
  const toast = useToast();
  const [r, setR] = useState(null);
  const [err, setErr] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { api.get(`/distributor-requests/${id}`).then((x) => setR(x.data.data)).catch((e) => setErr(errMsg(e))); }, [id]);
  useEffect(() => { load(); }, [load]);

  const act = async (fn, ok) => {
    setBusy(true);
    try { await fn(); toast.success(ok); load(); onChanged(); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const reply = (e) => { e.preventDefault(); act(async () => { await api.post(`/distributor-requests/${id}/messages`, { body: text.trim() }); setText(''); }, 'Reply sent'); };
  const setStatus = (status) => act(() => api.post(`/distributor-requests/${id}/status`, { status, ...(text.trim() ? { note: text.trim() } : {}) }).then(() => setText('')), 'Status updated');

  if (err) return <Modal title="Request" onClose={onClose}><p>{err}</p></Modal>;
  if (!r) return <Modal title="Request" onClose={onClose}><p className="muted">Loading...</p></Modal>;
  const closed = r.status === 'CLOSED';
  return (
    <Modal title={`${r.number}: ${r.subject}`} wide onClose={onClose}>
      <div className="px" style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <Pill s={r.status} /><strong>{r.distributor ? r.distributor.name : '-'}</strong>
        <span className="muted">{pretty(r.type)} &middot; opened {fd(r.createdAt)}</span>
      </div>
      <div className="px"><Thread first={r.first} messages={r.messages} mine="staff" /></div>
      {!closed && can.edit && (
        <form onSubmit={reply} style={{ marginTop: 14 }}>
          <div className="field"><label htmlFor="ar">Reply to the distributor</label>
            <textarea id="ar" className="input" rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={3000} /></div>
          <div className="row-actions" style={{ flexWrap: 'wrap' }}>
            <button className="btn btn-primary" disabled={busy || !text.trim()}>Send reply</button>
            <button type="button" className="btn" disabled={busy} onClick={() => setStatus('IN_REVIEW')}>Mark in review</button>
            {can.approve && <button type="button" className="btn" disabled={busy} onClick={() => setStatus('APPROVED')}>Approve</button>}
            {can.approve && <button type="button" className="btn btn-danger" disabled={busy} onClick={() => setStatus('REJECTED')}>Reject</button>}
            <button type="button" className="btn" disabled={busy} onClick={() => setStatus('CLOSED')}>Close</button>
          </div>
          <p className="hint">Status buttons also send what you typed as a message.</p>
        </form>
      )}
      {closed && <p className="hint">This request is closed.</p>}
    </Modal>
  );
}

export default function DistributorRequests() {
  const { has } = useAuth();
  const can = { edit: has('requests', 'EDIT'), approve: has('requests', 'APPROVE') };
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const r = await api.get('/distributor-requests', { params: { page, limit: 15, status: status || undefined, search: q || undefined } });
      setRows(r.data.data); setMeta(r.data.meta);
    } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
  }, [page, status, q]);
  useEffect(() => { load(); }, [load]);

  return (
    <>
      <div className="page-head"><div><h1>Portal requests</h1><p className="muted" style={{ margin: 0 }}>Quotes, samples, returns and support from distributors.</p></div></div>
      <div className="card">
        <form className="toolbar" onSubmit={(e) => { e.preventDefault(); setPage(1); setQ(search.trim()); }}>
          <input className="input" style={{ maxWidth: 260 }} placeholder="Search number, subject or distributor" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search" />
          <select className="input" style={{ maxWidth: 170 }} value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }} aria-label="Status">
            <option value="">All statuses</option>
            {['OPEN', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'CLOSED'].map((s) => <option key={s} value={s}>{pretty(s)}</option>)}
          </select>
          <button className="btn"><FiSearch /> Search</button>
        </form>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Request</th><th>Distributor</th><th>Type</th><th>Subject</th><th>Msgs</th><th>Updated</th><th>Status</th><th /></tr></thead>
            <tbody>
              {loading || error || !rows.length ? (
                <TableState cols={8} loading={loading} error={error} onRetry={load} emptyText="No requests yet." />
              ) : rows.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.number}</strong></td>
                  <td>{r.distributor ? r.distributor.name : '-'}{r.distributor && <><br /><span className="muted">{r.distributor.code}</span></>}</td>
                  <td>{pretty(r.type)}</td><td>{r.subject}</td><td>{r.messages}</td>
                  <td className="muted">{fd(r.updatedAt)}</td><td><Pill s={r.status} /></td>
                  <td><button className="btn btn-sm" title="Open" onClick={() => setOpen(r.id)}><FiEye /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination meta={meta} onPage={setPage} />
      </div>
      {open && <Detail id={open} can={can} onClose={() => setOpen(null)} onChanged={load} />}
    </>
  );
}