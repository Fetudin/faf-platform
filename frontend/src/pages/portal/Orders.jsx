import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiEye } from 'react-icons/fi';
import api, { errMsg } from '../../services/api';
import { useToast } from '../../components/common/Toast';
import Modal from '../../components/common/Modal';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import Pagination from '../../components/common/Pagination';
import TableState from '../../components/common/TableState';
import { etb, fd, pretty, Pill, Timeline } from '../../components/portal/ui';
import '../../styles/dashboard-theme.css';
import '../../styles/portal.css';

function Detail({ id, onClose, onChanged }) {
  const toast = useToast();
  const nav = useNavigate();
  const [o, setO] = useState(null);
  const [err, setErr] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.get(`/portal/orders/${id}`).then((r) => setO(r.data.data)).catch((e) => setErr(errMsg(e)));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const cancel = async () => {
    setBusy(true);
    try { await api.post(`/portal/orders/${id}/cancel`); toast.success('Order cancelled'); setConfirm(false); load(); onChanged(); }
    catch (e) { toast.error(errMsg(e)); setConfirm(false); } finally { setBusy(false); }
  };
  const reorder = () => nav('/app/portal/catalog', { state: { reorder: o.items.map((i) => ({ productId: i.productId, quantity: i.quantity })) } });

  if (err) return <Modal title="Order" onClose={onClose}><p>{err}</p></Modal>;
  if (!o) return <Modal title="Order" onClose={onClose}><p className="muted">Loading...</p></Modal>;

  return (
    <Modal title={`Order ${o.number}`} wide onClose={onClose}>
      <div className="px" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <span className="muted">Placed {fd(o.orderDate)}</span><Pill s={o.status} />
      </div>
      <div className="px"><Timeline status={o.status} /></div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Product</th><th>Qty</th><th>Unit price</th><th>Line total</th></tr></thead>
          <tbody>
            {o.items.map((i) => (
              <tr key={i.id}><td><strong>{i.name}</strong><br /><span className="muted">{i.sku}</span></td><td>{i.quantity} {i.unit}</td><td>{etb(i.unitPrice)}</td><td>{etb(i.lineTotal)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="px px-tot">
        <div><span>Subtotal</span><span>{etb(o.subtotal)}</span></div>
        {o.discount > 0 && <div><span>Discount</span><span>- {etb(o.discount)}</span></div>}
        <div><span>VAT</span><span>{etb(o.vat)}</span></div>
        <div className="big"><span>Total</span><span>{etb(o.total)}</span></div>
      </div>
      {o.notes && <p className="muted">Note: {o.notes}</p>}

      <div className="row-actions" style={{ marginTop: 16, flexWrap: 'wrap' }}>
        <button className="btn" onClick={reorder}>Reorder</button>
        {o.status === 'REQUESTED' && <button className="btn btn-danger" onClick={() => setConfirm(true)}>Cancel order</button>}
      </div>

      {o.invoices.length > 0 && (
        <div className="px" style={{ marginTop: 18 }}>
          <h3>Invoices</h3>
          <ul className="px-hist">{o.invoices.map((i) => <li key={i.id}>{i.number} <Pill s={i.status} /> <span className="muted">balance {etb(i.outstanding)}</span></li>)}</ul>
        </div>
      )}
      <div className="px" style={{ marginTop: 18 }}>
        <h3>History</h3>
        <ul className="px-hist">
          {o.history.map((h) => <li key={h.id}><Pill s={h.status} /> <span className="muted">{new Date(h.at).toLocaleString()}</span>{h.note ? ` - ${h.note}` : ''}</li>)}
        </ul>
      </div>
      {confirm && <ConfirmDialog danger title="Cancel order" message={`Cancel order ${o.number}?`} confirmText="Cancel order" busy={busy} onConfirm={cancel} onCancel={() => setConfirm(false)} />}
    </Modal>
  );
}

export default function PortalOrders() {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [open, setOpen] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const r = await api.get('/portal/orders', { params: { page, limit: 15, status: status || undefined } });
      setRows(r.data.data); setMeta(r.data.meta);
    } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
  }, [page, status]);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="px">
      <div className="px-head"><h1 className="fx-title">My <span className="fx-glow">orders</span></h1><div className="fx-sub">Track every order from request to delivery.</div></div>
      <div className="card" style={{ marginTop: 16 }}>
        <div className="toolbar">
          <select className="input" style={{ maxWidth: 200 }} value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }} aria-label="Status">
            <option value="">All statuses</option>
            {['REQUESTED', 'APPROVED', 'IN_PRODUCTION', 'READY', 'SHIPPED', 'DELIVERED', 'CANCELLED'].map((s) => <option key={s} value={s}>{pretty(s)}</option>)}
          </select>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Order</th><th>Date</th><th>Items</th><th>Total</th><th>Status</th><th /></tr></thead>
            <tbody>
              {loading || error || !rows.length ? (
                <TableState cols={6} loading={loading} error={error} onRetry={load} emptyText="No orders yet. Open Order products to place your first one." />
              ) : rows.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.number}</strong></td><td className="muted">{fd(r.orderDate)}</td><td>{r.itemCount}</td>
                  <td>{etb(r.total)}</td><td><Pill s={r.status} /></td>
                  <td><button className="btn btn-sm" title="Open" onClick={() => setOpen(r.id)}><FiEye /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination meta={meta} onPage={setPage} />
      </div>
      {open && <Detail id={open} onClose={() => setOpen(null)} onChanged={load} />}
    </div>
  );
}