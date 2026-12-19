import { useCallback, useEffect, useState } from 'react';
import { FiSearch, FiTrash2 } from 'react-icons/fi';
import api, { errMsg } from '../../../services/api';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../components/common/Toast';
import Modal from '../../../components/common/Modal';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import Pagination from '../../../components/common/Pagination';
import TableState from '../../../components/common/TableState';

export default function InboxPage({ config }) {
  const { has } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('');
  const [view, setView] = useState(null);
  const [edit, setEdit] = useState({ status: '', note: '' });
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const r = await api.get(config.endpoint, { params: { page, limit: 20, search: q || undefined, [config.filter.key]: filter || undefined } });
      setRows(r.data.data);
      setMeta(r.data.meta);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, [config, page, q, filter]);
  useEffect(() => { load(); }, [load]);

  const open = async (row) => {
    setView(row);
    setEdit({ status: row.status || '', note: row[config.noteField] || '' });
    if (config.readFlag && !row.isRead && has('cms', 'EDIT')) {
      try { await api.patch(`${config.endpoint}/${row.id}`, { isRead: true }); load(); } catch (e) { /* ignore */ }
    }
  };

  const save = async () => {
    setBusy(true);
    try {
      await api.patch(`${config.endpoint}/${view.id}`, { status: edit.status, [config.noteField]: edit.note });
      toast.success('Saved');
      setView(null);
      load();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try {
      await api.delete(`${config.endpoint}/${view.id}`);
      toast.success('Deleted');
      setDel(false); setView(null); load();
    } catch (e) { toast.error(errMsg(e)); setDel(false); } finally { setBusy(false); }
  };

  return (
    <>
      <div className="page-head"><div><h1>{config.title}</h1><p className="muted" style={{ margin: 0 }}>{config.subtitle}</p></div></div>
      <div className="card">
        <form className="toolbar" onSubmit={(e) => { e.preventDefault(); setPage(1); setQ(search.trim()); }}>
          <input className="input" style={{ maxWidth: 260 }} placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search" />
          <select className="input" style={{ maxWidth: 180 }} value={filter} onChange={(e) => { setPage(1); setFilter(e.target.value); }} aria-label="Filter">
            <option value="">{config.filter.all}</option>
            {config.filter.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <button className="btn"><FiSearch /> Search</button>
        </form>
        <div className="table-wrap">
          <table className="table">
            <thead><tr>{config.columns.map((c) => <th key={c.label}>{c.label}</th>)}</tr></thead>
            <tbody>
              {loading || error || !rows.length ? (
                <TableState cols={config.columns.length} loading={loading} error={error} onRetry={load} emptyText="Nothing received yet." />
              ) : rows.map((r) => (
                <tr key={r.id} className="clickable" onClick={() => open(r)} style={config.readFlag && !r.isRead ? { fontWeight: 600 } : undefined}>
                  {config.columns.map((c) => <td key={c.label}>{c.render(r)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination meta={meta} onPage={setPage} />
      </div>

      {view && (
        <Modal title={config.detailTitle(view)} wide onClose={() => setView(null)}
          footer={<>
            {has('cms', 'DELETE') && <button className="btn btn-danger" onClick={() => setDel(true)}><FiTrash2 /> Delete</button>}
            <button className="btn" onClick={() => setView(null)}>Close</button>
            {config.statuses && has('cms', 'EDIT') && <button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving...' : 'Save'}</button>}
          </>}>
          {config.detail(view)}
          {config.statuses && (
            <>
              <div className="field"><label htmlFor="st">Status</label>
                <select id="st" className="input" value={edit.status} disabled={!has('cms', 'EDIT')} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
                  {config.statuses.map((s) => <option key={s} value={s}>{s}</option>)}
                </select></div>
              <div className="field"><label htmlFor="nt">Internal note</label>
                <textarea id="nt" className="input" rows={3} value={edit.note} disabled={!has('cms', 'EDIT')} onChange={(e) => setEdit({ ...edit, note: e.target.value })} /></div>
            </>
          )}
        </Modal>
      )}
      {del && <ConfirmDialog danger title="Delete" message="Delete this entry permanently?" confirmText="Delete" busy={busy} onConfirm={remove} onCancel={() => setDel(false)} />}
    </>
  );
}