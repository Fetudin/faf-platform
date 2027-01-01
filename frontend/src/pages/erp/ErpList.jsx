import { useCallback, useEffect, useRef, useState } from 'react';
import { FiDownload, FiPlus } from 'react-icons/fi';
import { downloadPdf, fetchAll, textOf } from '../../lib/pdf';
import { ReportPicker, loadStaff } from '../../components/attendance/Attendance';
import api, { errMsg } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/common/Toast';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import Pagination from '../../components/common/Pagination';
import TableState from '../../components/common/TableState';
import FormModal from './FormModal';
import { useLocation } from 'react-router-dom';
import RecordDetail from './RecordDetail';
import ShareLogin from './ShareLogin';

export const money = (n) => `${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ETB`;
export const day = (d) => (d ? new Date(d).toLocaleDateString('en-GB') : '-');
export const nm = (o) => (o && (o.en || o.am)) || '';
export const Status = ({ v }) => {
  const good = ['APPROVED', 'COMPLETED', 'RELEASED', 'PASS', 'PAID', 'DELIVERED', 'DONE'];
  const bad = ['REJECTED', 'CANCELLED', 'FAIL', 'VOID'];
  return <span className={`badge ${good.includes(v) ? 'green' : bad.includes(v) ? 'red' : 'blue'}`}>{v}</span>;
};

// config: { module, title, subtitle, endpoint, columns, rows?, actions:[{label,path,perm,when,danger}],
//           create:{ title, endpoint, fields, build? }, forms:[{label,perm,when,title,endpoint(row),fields|prepare(row),initial?(row),build?(vals,row)}] }
export default function ErpList({ config }) {
  const { has, user } = useAuth();
  const [exporting, setExporting] = useState(false);
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [ask, setAsk] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState(null);
  const [share, setShare] = useState(null);
  const location = useLocation();
  const find = location.state && location.state.find;
  const shown = useRef('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const r = await api.get(config.endpoint, { params: { page, limit: 20 } });
      setRows(config.rows ? config.rows(r.data.data) : r.data.data);
      setMeta(r.data.meta || null);
    } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
  }, [config, page]);
  useEffect(() => { load(); }, [load]);
  // opened from a notification: show the record it talks about
  useEffect(() => {
    if (!find || shown.current === location.key) return;
    const hit = rows.find((r) => [r.number, r.companyName, r.code].some((v) => v && find.includes(v)));
    if (hit) { shown.current = location.key; setView(hit); }
  }, [rows, location.key]);

  const run = async () => {
    setBusy(true);
    try { await api.post(ask.action.path(ask.row), {}); toast.success('Done'); setAsk(null); load(); }
    catch (e) { toast.error(errMsg(e)); setAsk(null); } finally { setBusy(false); }
  };

  const openForm = async (def, row) => {
    try {
      const extra = def.prepare ? await def.prepare(row) : {};
      setForm({ def, row, fields: extra.fields || def.fields, initial: extra.initial || (def.initial ? def.initial(row) : undefined) });
    } catch (e) { toast.error(errMsg(e)); }
  };
  const submitForm = async (vals) => {
    const body = form.def.build ? form.def.build(vals, form.row) : vals;
    const res = await api[form.def.method || 'post'](form.def.endpoint(form.row), body);
    if (res.data && res.data.data && res.data.data.share) setShare(res.data.data.share);
    toast.success('Saved');
    load();
  };

  const exportPdf = async () => {
    setExporting(true);
    try {
      const all = await fetchAll(api, config.endpoint);
      const list = config.rows ? config.rows(all) : all;
      downloadPdf({ title: config.title, subtitle: `${list.length} records`, by: user.fullName,
        tables: [{ columns: config.columns.map((c) => c.label), rows: list.map((r) => config.columns.map((c) => textOf(c.render(r)))) }] });
    } catch (e) { toast.error(errMsg(e)); } finally { setExporting(false); }
  };

  const acts = (config.actions || []).filter((a) => has(config.module, a.perm));
  const forms = (config.forms || []).filter((f) => has(config.module, f.perm));
  const hasRowActions = acts.length > 0 || forms.length > 0;
  const canCreate = config.create && has(config.module, 'CREATE');

  return (
    <>
      <div className="page-head">
        <div><h1>{config.title}</h1><p className="muted" style={{ margin: 0 }}>{config.subtitle}</p></div>
        <button className="btn" disabled={exporting} onClick={exportPdf}><FiDownload /> {exporting ? 'Preparing...' : 'Download PDF'}</button>
        {canCreate && <button className="btn btn-primary" onClick={() => openForm({ ...config.create, endpoint: () => config.create.endpoint }, null)}><FiPlus /> {config.create.label || 'New'}</button>}
      </div>
      {config.endpoint === '/hr/attendance' && <div className="card"><h2 style={{ marginTop: 0 }}>Attendance report</h2><ReportPicker load={loadStaff} /></div>}
      <div className="card">
        <div className="table-wrap">
          <table className="table">
            <thead><tr>{config.columns.map((c) => <th key={c.label}>{c.label}</th>)}{hasRowActions && <th>Actions</th>}</tr></thead>
            <tbody>
              {loading || error || !rows.length ? (
                <TableState cols={config.columns.length + (hasRowActions ? 1 : 0)} loading={loading} error={error} onRetry={load} emptyText="Nothing here yet." />
              ) : rows.map((r) => (
                <tr key={r.id} className="clickable" onClick={(e) => { if (!e.target.closest('button, a, input, select')) setView(r); }}>
                  {config.columns.map((c) => <td key={c.label}>{c.render(r)}</td>)}
                  {hasRowActions && (
                    <td><div className="row-actions">
                      {forms.filter((f) => !f.when || f.when(r)).map((f) => <button key={f.label} className="btn btn-sm btn-primary" onClick={() => openForm(f, r)}>{f.label}</button>)}
                      {acts.filter((a) => !a.when || a.when(r)).map((a) => <button key={a.label} className={`btn btn-sm ${a.danger ? 'btn-danger' : ''}`} onClick={() => setAsk({ action: a, row: r })}>{a.label}</button>)}
                    </div></td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination meta={meta} onPage={setPage} />
      </div>
      {view && <RecordDetail config={config} row={view} onClose={() => setView(null)}
        actions={[
          ...forms.filter((x) => !x.when || x.when(view)).map((x) => ({ label: x.label, run: () => openForm(x, view) })),
          ...acts.filter((x) => !x.when || x.when(view)).map((x) => ({ label: x.label, danger: x.danger, run: () => setAsk({ action: x, row: view }) })),
        ]} />}
      {share && <ShareLogin share={share} onClose={() => setShare(null)} />}
      {ask && <ConfirmDialog danger={ask.action.danger} title={ask.action.label} message={`${ask.action.label}: are you sure?`} confirmText={ask.action.label} busy={busy} onConfirm={run} onCancel={() => setAsk(null)} />}
      {form && <FormModal title={form.def.title || form.def.label} fields={form.fields} initial={form.initial} onSubmit={submitForm} onClose={() => setForm(null)} />}
    </>
  );
}