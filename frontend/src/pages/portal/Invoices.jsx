import { useCallback, useEffect, useState } from 'react';
import { FiEye } from 'react-icons/fi';
import api, { errMsg } from '../../services/api';
import Modal from '../../components/common/Modal';
import Pagination from '../../components/common/Pagination';
import TableState from '../../components/common/TableState';
import { etb, fd, pretty, Pill } from '../../components/portal/ui';
import '../../styles/dashboard-theme.css';
import '../../styles/portal.css';

function Detail({ id, onClose }) {
  const [i, setI] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api.get(`/portal/invoices/${id}`).then((r) => setI(r.data.data)).catch((e) => setErr(errMsg(e))); }, [id]);
  if (err) return <Modal title="Invoice" onClose={onClose}><p>{err}</p></Modal>;
  if (!i) return <Modal title="Invoice" onClose={onClose}><p className="muted">Loading...</p></Modal>;
  return (
    <Modal title={`Invoice ${i.number}`} wide onClose={onClose}>
      <div className="px" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <span className="muted">Issued {fd(i.issueDate)} &middot; Due {fd(i.dueDate)}{i.orderNumber ? ` · Order ${i.orderNumber}` : ''}</span><Pill s={i.status} />
      </div>
      <div className="table-wrap" style={{ marginTop: 14 }}>
        <table className="table">
          <thead><tr><th>Product</th><th>Qty</th><th>Unit price</th><th>Line total</th></tr></thead>
          <tbody>
            {i.items.map((x) => <tr key={x.id}><td><strong>{x.name}</strong><br /><span className="muted">{x.sku}</span></td><td>{x.quantity} {x.unit}</td><td>{etb(x.unitPrice)}</td><td>{etb(x.lineTotal)}</td></tr>)}
          </tbody>
        </table>
      </div>
      <div className="px px-tot">
        <div><span>Subtotal</span><span>{etb(i.subtotal)}</span></div>
        <div><span>VAT</span><span>{etb(i.vat)}</span></div>
        <div className="big"><span>Total</span><span>{etb(i.total)}</span></div>
        <div><span>Paid</span><span>{etb(i.paid)}</span></div>
        <div><span>Balance due</span><strong>{etb(i.outstanding)}</strong></div>
      </div>
      {i.payments.length > 0 && (
        <div className="px" style={{ marginTop: 18 }}>
          <h3>Payments received</h3>
          <ul className="px-hist">{i.payments.map((p) => <li key={p.id}>{etb(p.amount)} &middot; {pretty(p.method)} <span className="muted">&middot; {new Date(p.paidAt).toLocaleDateString()}{p.reference ? ` · ${p.reference}` : ''}</span></li>)}</ul>
        </div>
      )}
      <p className="hint">To pay, use the bank details your account manager gave you and quote the invoice number. We record your payment when it arrives.</p>
    </Modal>
  );
}

export default function PortalInvoices() {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [open, setOpen] = useState(null);
  const [k, setK] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const r = await api.get('/portal/invoices', { params: { page, limit: 15, status: status || undefined } });
      setRows(r.data.data); setMeta(r.data.meta);
    } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
  }, [page, status]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api.get('/portal/summary').then((r) => setK(r.data.data.kpis)).catch(() => {}); }, []);

  return (
    <div className="px">
      <div className="px-head"><h1 className="fx-title"><span className="fx-glow">Invoices</span> and payments</h1><div className="fx-sub">Everything you owe and everything you have paid.</div></div>
      {k && (
        <div className="fx-grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', display: 'grid' }}>
          <div className="glass"><div className="fx-label">Outstanding</div><div className="px-big">{etb(k.outstanding)}</div></div>
          <div className="glass"><div className="fx-label">Overdue</div><div className="px-big" style={{ color: k.overdue > 0 ? '#f87171' : undefined }}>{etb(k.overdue)}</div></div>
          <div className="glass"><div className="fx-label">Credit available</div><div className="px-big">{k.creditAvailable === null ? 'No limit' : etb(k.creditAvailable)}</div></div>
        </div>
      )}
      <div className="card" style={{ marginTop: 18 }}>
        <div className="toolbar">
          <select className="input" style={{ maxWidth: 200 }} value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }} aria-label="Status">
            <option value="">All statuses</option>
            {['ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'VOID'].map((s) => <option key={s} value={s}>{pretty(s)}</option>)}
          </select>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Invoice</th><th>Issued</th><th>Due</th><th>Total</th><th>Balance</th><th>Status</th><th /></tr></thead>
            <tbody>
              {loading || error || !rows.length ? (
                <TableState cols={7} loading={loading} error={error} onRetry={load} emptyText="No invoices yet." />
              ) : rows.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.number}</strong>{r.orderNumber && <><br /><span className="muted">{r.orderNumber}</span></>}</td>
                  <td className="muted">{fd(r.issueDate)}</td><td className="muted">{fd(r.dueDate)}</td>
                  <td>{etb(r.total)}</td><td>{etb(r.outstanding)}</td><td><Pill s={r.status} /></td>
                  <td><button className="btn btn-sm" title="Open" onClick={() => setOpen(r.id)}><FiEye /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination meta={meta} onPage={setPage} />
      </div>
      {open && <Detail id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}