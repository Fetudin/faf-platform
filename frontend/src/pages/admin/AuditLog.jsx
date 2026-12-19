import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../../services/api';
import Modal from '../../components/common/Modal';
import Pagination from '../../components/common/Pagination';
import TableState from '../../components/common/TableState';

export default function AuditLog() {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ entity: '', action: '', from: '', to: '' });
  const [applied, setApplied] = useState(filters);
  const [view, setView] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 20 };
      if (applied.entity) params.entity = applied.entity;
      if (applied.action) params.action = applied.action;
      if (applied.from) params.from = `${applied.from}T00:00:00`;
      if (applied.to) params.to = `${applied.to}T23:59:59`;
      const r = await api.get('/audit-logs', { params });
      setRows(r.data.data);
      setMeta(r.data.meta);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, [page, applied]);

  useEffect(() => { load(); }, [load]);

  const apply = (e) => { e.preventDefault(); setPage(1); setApplied(filters); };
  const set = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });

  return (
    <>
      <div className="page-head"><div><h1>Audit Log</h1><p className="muted" style={{ margin: 0 }}>Who did what, and when. Click a row to see the changes.</p></div></div>
      <div className="card">
        <form className="toolbar" onSubmit={apply}>
          <input className="input" style={{ maxWidth: 160 }} placeholder="Entity (User, Role...)" value={filters.entity} onChange={set('entity')} aria-label="Entity" />
          <input className="input" style={{ maxWidth: 160 }} placeholder="Action (CREATE...)" value={filters.action} onChange={set('action')} aria-label="Action" />
          <input className="input" style={{ maxWidth: 160 }} type="date" value={filters.from} onChange={set('from')} aria-label="From date" />
          <input className="input" style={{ maxWidth: 160 }} type="date" value={filters.to} onChange={set('to')} aria-label="To date" />
          <button className="btn">Filter</button>
        </form>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>When</th><th>User</th><th>Action</th><th>Entity</th><th>IP</th></tr></thead>
            <tbody>
              {loading || error || !rows.length ? (
                <TableState cols={5} loading={loading} error={error} onRetry={load} emptyText="No audit entries match." />
              ) : rows.map((r) => (
                <tr key={r.id} className="clickable" onClick={() => setView(r)}>
                  <td>{new Date(r.createdAt).toLocaleString()}</td>
                  <td>{r.user ? r.user.fullName : <span className="muted">System</span>}<br /><span className="muted">{r.user && r.user.email}</span></td>
                  <td><span className="badge blue">{r.action}</span></td>
                  <td>{r.entity}</td>
                  <td className="muted">{r.ip || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination meta={meta} onPage={setPage} />
      </div>

      {view && (
        <Modal title={`${view.action} ${view.entity}`} onClose={() => setView(null)} wide>
          <p className="muted">{new Date(view.createdAt).toLocaleString()} · {view.user ? view.user.email : 'System'} · record {view.entityId || '-'}</p>
          {view.before && (<><h2>Before</h2><pre className="json">{JSON.stringify(view.before, null, 2)}</pre></>)}
          {view.after && (<><h2>After</h2><pre className="json">{JSON.stringify(view.after, null, 2)}</pre></>)}
          {!view.before && !view.after && <p>No data was recorded for this event.</p>}
        </Modal>
      )}
    </>
  );
}