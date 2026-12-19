import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Clock, ShoppingCart, TrendingUp, Wallet } from 'lucide-react';
import { FiPlus, FiSearch, FiEye, FiTrash2 } from 'react-icons/fi';
import api, { errMsg } from '../../services/api';
import { label } from '../../services/inv';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/common/Toast';
import Modal from '../../components/common/Modal';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import Pagination from '../../components/common/Pagination';
import TableState from '../../components/common/TableState';
import StatCard from '../../components/fx/StatCard';
import '../../styles/dashboard-theme.css';
import '../../styles/sales.css';

const etb = (n) => 'ETB ' + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
const fd = (x) => (x ? new Date(x).toLocaleDateString() : '-');
const pretty = (s) => String(s || '').replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
const Pill = ({ s }) => <span className="so-st" data-s={s}>{pretty(s)}</span>;
const STEPS = ['REQUESTED', 'APPROVED', 'IN_PRODUCTION', 'READY', 'SHIPPED', 'DELIVERED'];
const METHODS = ['CASH', 'BANK_TRANSFER', 'CHEQUE', 'TELEBIRR', 'CHAPA'];
const lineTotal = (i) => i.quantity * i.unitPrice * (1 - (i.discountPct || 0) / 100);
const invStatus = (i) => (i.isOverdue ? 'OVERDUE' : i.status);

function Timeline({ status }) {
  const idx = STEPS.indexOf(status);
  return (
    <div className="so-tl">
      {STEPS.map((s, i) => (
        <div key={s} className={`so-step ${idx >= 0 && i <= idx ? 'done' : ''} ${i === idx ? 'now' : ''}`}>
          <motion.i initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: i * 0.07 }} />
          <span>{pretty(s)}</span>
        </div>
      ))}
    </div>
  );
}

/* ----------------------------- new order ----------------------------- */
const blankLine = () => ({ productId: '', quantity: '1', discountPct: '0' });

function NewOrder({ onClose, onCreated }) {
  const toast = useToast();
  const [dists, setDists] = useState([]);
  const [distributorId, setDistributorId] = useState('');
  const [prices, setPrices] = useState({ tier: null, distributor: null, items: [] });
  const [lines, setLines] = useState([blankLine()]);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get('/lookup/distributors').then((r) => setDists(r.data.data || [])).catch((e) => toast.error(errMsg(e)));
  }, []); // eslint-disable-line
  useEffect(() => {
    setLines([blankLine()]);
    if (!distributorId) { setPrices({ tier: null, distributor: null, items: [] }); return; }
    api.get(`/distributors/${distributorId}/prices`).then((r) => setPrices(r.data.data)).catch((e) => toast.error(errMsg(e)));
  }, [distributorId]); // eslint-disable-line

  const sellable = useMemo(() => prices.items.filter((i) => i.unitPrice > 0), [prices]);
  const byId = useMemo(() => new Map(sellable.map((i) => [i.productId, i])), [sellable]);
  const setLine = (i, k, v) => setLines((ls) => ls.map((l, x) => (x === i ? { ...l, [k]: v } : l)));
  const lt = (l) => { const p = byId.get(l.productId); return p ? Number(l.quantity || 0) * p.unitPrice * (1 - Number(l.discountPct || 0) / 100) : 0; };
  const subtotal = lines.reduce((a, l) => a + lt(l), 0);

  const submit = async (e) => {
    e.preventDefault();
    const items = lines.filter((l) => l.productId).map((l) => ({ productId: l.productId, quantity: Number(l.quantity), discountPct: Number(l.discountPct || 0) }));
    if (!items.length) return toast.error('Add at least one product');
    setSaving(true);
    try {
      const r = await api.post('/sales/orders', { distributorId, items, ...(notes ? { notes } : {}) });
      toast.success(`Order ${r.data.data.number} created`);
      onCreated();
    } catch (err) { toast.error(errMsg(err)); } finally { setSaving(false); }
  };

  return (
    <Modal title="New order" wide onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" form="so-form" disabled={saving}>{saving ? 'Saving...' : 'Create order'}</button></>}>
      <form id="so-form" onSubmit={submit}>
        <div className="field"><label htmlFor="sd">Distributor</label>
          <select id="sd" className="input" value={distributorId} onChange={(e) => setDistributorId(e.target.value)} required>
            <option value="">Select distributor</option>
            {dists.map((d) => <option key={d.id} value={d.id}>{d.code} · {d.name}</option>)}
          </select>
          {prices.tier && <span className="hint">Price tier {prices.tier.name}: {prices.tier.discountPct}% off the base price</span>}
          {prices.distributor && prices.distributor.creditLimit > 0 && <span className="hint">Credit limit {etb(prices.distributor.creditLimit)} (checked when the order is approved)</span>}
        </div>

        {distributorId && (
          <>
            <div className="so-lines head"><span>Product</span><span>Qty</span><span>Disc %</span><span>Line total</span><span /></div>
            {lines.map((l, i) => {
              const p = byId.get(l.productId);
              const taken = new Set(lines.filter((_, x) => x !== i).map((x) => x.productId));
              return (
                <div className="so-lines" key={i}>
                  <select className="input" value={l.productId} onChange={(e) => setLine(i, 'productId', e.target.value)} aria-label="Product">
                    <option value="">Select product</option>
                    {sellable.filter((x) => !taken.has(x.productId)).map((x) => <option key={x.productId} value={x.productId}>{x.sku} · {x.name} · {etb(x.unitPrice)} · available {x.available}</option>)}
                  </select>
                  <input className="input" type="number" min="0" step="any" value={l.quantity} onChange={(e) => setLine(i, 'quantity', e.target.value)} aria-label="Quantity" />
                  <input className="input" type="number" min="0" max="100" step="any" value={l.discountPct} onChange={(e) => setLine(i, 'discountPct', e.target.value)} aria-label="Discount percent" />
                  <span>{p ? etb(lt(l)) : '-'}</span>
                  <button type="button" className="btn btn-sm btn-danger" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, x) => x !== i))} aria-label="Remove line"><FiTrash2 /></button>
                </div>
              );
            })}
            {!sellable.length && <p className="hint">No finished goods with a price above 0. Create one under Inventory &gt; New item (kind Finished good, with a base price).</p>}
            <button type="button" className="btn btn-sm" onClick={() => setLines((ls) => [...ls, blankLine()])}><FiPlus /> Add line</button>
            <div className="so-tot">
              <div className="big"><span>Subtotal (estimate)</span><span>{etb(subtotal)}</span></div>
              <span className="hint">VAT is added by the server when the order is created.</span>
            </div>
            <div className="field" style={{ marginTop: 14 }}><label htmlFor="sn">Notes (optional)</label>
              <input id="sn" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
            </div>
          </>
        )}
      </form>
    </Modal>
  );
}

/* ---------------------------- order detail ---------------------------- */
function OrderDetail({ order, can, onClose, onChanged, onOpenInvoice }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [ship, setShip] = useState(null);
  const [whs, setWhs] = useState([]);
  const [cancel, setCancel] = useState(false);
  const o = order;
  const st = o.status;
  const hasInvoice = o.invoices.some((i) => i.status !== 'VOID');
  const canInvoice = can.create && !['REQUESTED', 'CANCELLED', 'RETURNED'].includes(st) && !hasInvoice;
  const cancellable = ['REQUESTED', 'APPROVED', 'IN_PRODUCTION', 'READY'].includes(st);

  const go = async (status, extra = {}) => {
    setBusy(true);
    try {
      await api.post(`/sales/orders/${o.id}/status`, { status, ...extra });
      toast.success('Order updated');
      setShip(null); setCancel(false);
      await onChanged(o);
    } catch (e) { toast.error(errMsg(e)); setCancel(false); } finally { setBusy(false); }
  };
  const makeInvoice = async () => {
    setBusy(true);
    try {
      const r = await api.post('/sales/invoices', { orderId: o.id });
      toast.success(`Draft invoice ${r.data.data.number} created. Open it to issue it.`);
      await onChanged(o);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const startShip = async () => {
    try {
      const r = await api.get('/lookup/warehouses');
      setWhs(r.data.data || []);
      setShip('');
    } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <Modal title={`Order ${o.number}`} wide onClose={onClose}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div><strong>{o.party ? o.party.name : '-'}</strong> {o.party && <span className="muted">· {o.party.code} · {o.partyType}</span>}<br /><span className="muted">{fd(o.orderDate)}</span></div>
        <Pill s={st} />
      </div>
      <Timeline status={st} />

      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Product</th><th>Qty</th><th>Unit price</th><th>Disc</th><th>Line total</th></tr></thead>
          <tbody>
            {o.items.map((i) => (
              <tr key={i.id}>
                <td><strong>{label(i.name)}</strong><br /><span className="muted">{i.sku}</span></td>
                <td>{i.quantity} {i.unit}</td><td>{etb(i.unitPrice)}</td>
                <td>{i.discountPct ? i.discountPct + '%' : '-'}</td><td>{etb(lineTotal(i))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="so-tot">
        <div><span>Subtotal</span><span>{etb(o.subtotal)}</span></div>
        {o.discount > 0 && <div><span>Discount</span><span>- {etb(o.discount)}</span></div>}
        <div><span>VAT</span><span>{etb(o.vat)}</span></div>
        <div className="big"><span>Total</span><span>{etb(o.total)}</span></div>
      </div>
      {o.notes && <p className="muted">Note: {o.notes}</p>}

      <div className="row-actions" style={{ marginTop: 16, flexWrap: 'wrap' }}>
        {st === 'REQUESTED' && can.approve && <button className="btn btn-primary" disabled={busy} onClick={() => go('APPROVED')}>Approve</button>}
        {st === 'REQUESTED' && !can.approve && <span className="muted">Waiting for someone with approval permission.</span>}
        {can.edit && st === 'APPROVED' && <button className="btn" disabled={busy} onClick={() => go('IN_PRODUCTION')}>Send to production</button>}
        {can.edit && ['APPROVED', 'IN_PRODUCTION'].includes(st) && <button className="btn" disabled={busy} onClick={() => go('READY')}>Mark ready</button>}
        {can.edit && st === 'READY' && ship === null && <button className="btn btn-primary" onClick={startShip}>Ship order</button>}
        {can.edit && st === 'SHIPPED' && <button className="btn btn-primary" disabled={busy} onClick={() => go('DELIVERED')}>Mark delivered</button>}
        {canInvoice && <button className="btn" disabled={busy} onClick={makeInvoice}>Create invoice</button>}
        {can.edit && cancellable && <button className="btn btn-danger" disabled={busy} onClick={() => setCancel(true)}>Cancel order</button>}
      </div>

      {ship !== null && st === 'READY' && (
        <div className="so-ship">
          <div className="field" style={{ marginBottom: 10 }}><label htmlFor="sw">Ship from warehouse (stock is deducted now)</label>
            <select id="sw" className="input" value={ship} onChange={(e) => setShip(e.target.value)}>
              <option value="">Select warehouse</option>
              {whs.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}
            </select>
          </div>
          <button className="btn btn-primary" disabled={busy || !ship} onClick={() => go('SHIPPED', { warehouseId: ship })}>{busy ? 'Please wait...' : 'Confirm shipment'}</button>{' '}
          <button className="btn" onClick={() => setShip(null)}>Back</button>
        </div>
      )}

      {o.invoices.length > 0 && (
        <>
          <h3 style={{ marginTop: 20 }}>Invoices</h3>
          <div className="row-actions">
            {o.invoices.map((i) => <button key={i.id} className="btn btn-sm" onClick={() => onOpenInvoice(i.number)}>{i.number} <Pill s={i.status} /></button>)}
          </div>
        </>
      )}

      <h3 style={{ marginTop: 20 }}>History</h3>
      <ul className="so-hist">
        {o.history.map((h) => (
          <li key={h.id}><Pill s={h.status} /> <span className="muted">{new Date(h.at).toLocaleString()}{h.by ? ` · ${h.by}` : ''}</span>{h.note ? ` · ${h.note}` : ''}</li>
        ))}
      </ul>

      {cancel && (
        <ConfirmDialog danger title="Cancel order" message={`Cancel order ${o.number}? The distributor will be notified.`}
          confirmText="Cancel order" busy={busy} onConfirm={() => go('CANCELLED')} onCancel={() => setCancel(false)} />
      )}
    </Modal>
  );
}

/* --------------------------- invoice detail --------------------------- */
function InvoiceDetail({ inv, can, onClose, onChanged }) {
  const toast = useToast();
  const [pay, setPay] = useState({ amount: String(inv.outstanding), method: 'BANK_TRANSFER', reference: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => { setPay((p) => ({ ...p, amount: String(inv.outstanding) })); }, [inv.outstanding]);

  const act = async (fn, okMsg) => {
    setBusy(true);
    try { await fn(); toast.success(okMsg); await onChanged(inv); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const open = ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'].includes(inv.status) && inv.outstanding > 0;
  const canVoid = can.approve && ['DRAFT', 'ISSUED', 'OVERDUE'].includes(inv.status) && inv.paidAmount === 0;

  return (
    <Modal title={`Invoice ${inv.number}`} wide onClose={onClose}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div><strong>{inv.party ? inv.party.name : '-'}</strong><br /><span className="muted">{inv.status === 'DRAFT' ? 'Draft, not issued yet' : `Issued ${fd(inv.issueDate)} · Due ${fd(inv.dueDate)}`}{inv.order ? ` · Order ${inv.order}` : ''}</span></div>
        <Pill s={invStatus(inv)} />
      </div>
      <div className="table-wrap" style={{ marginTop: 14 }}>
        <table className="table">
          <thead><tr><th>Product</th><th>Qty</th><th>Unit price</th><th>Disc</th><th>Line total</th></tr></thead>
          <tbody>
            {inv.items.map((i) => (
              <tr key={i.id}><td><strong>{label(i.name)}</strong><br /><span className="muted">{i.sku}</span></td><td>{i.quantity} {i.unit}</td><td>{etb(i.unitPrice)}</td><td>{i.discountPct ? i.discountPct + '%' : '-'}</td><td>{etb(lineTotal(i))}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="so-tot">
        <div><span>Subtotal</span><span>{etb(inv.subtotal)}</span></div>
        <div><span>VAT</span><span>{etb(inv.vat)}</span></div>
        <div className="big"><span>Total</span><span>{etb(inv.total)}</span></div>
        <div><span>Paid</span><span>{etb(inv.paidAmount)}</span></div>
        <div><span>Balance</span><strong>{etb(inv.outstanding)}</strong></div>
      </div>

      {inv.payments.length > 0 && (
        <>
          <h3 style={{ marginTop: 20 }}>Payments</h3>
          <ul className="so-hist">
            {inv.payments.map((p) => <li key={p.id}>{etb(p.amount)} · {pretty(p.method)} <span className="muted">· {new Date(p.paidAt).toLocaleString()}{p.reference ? ` · ${p.reference}` : ''}</span></li>)}
          </ul>
        </>
      )}

      <div className="row-actions" style={{ marginTop: 16 }}>
        {inv.status === 'DRAFT' && can.approve && <button className="btn btn-primary" disabled={busy} onClick={() => act(() => api.post(`/sales/invoices/${inv.id}/issue`), 'Invoice issued')}>Issue invoice</button>}
        {inv.status === 'DRAFT' && !can.approve && <span className="muted">Issuing needs approval permission.</span>}
        {canVoid && <button className="btn btn-danger" disabled={busy} onClick={() => act(() => api.post(`/sales/invoices/${inv.id}/void`), 'Invoice voided')}>Void invoice</button>}
      </div>

      {can.create && open && (
        <form className="so-ship" onSubmit={(e) => { e.preventDefault(); act(() => api.post('/sales/payments', { invoiceId: inv.id, amount: Number(pay.amount), method: pay.method, ...(pay.reference ? { reference: pay.reference } : {}) }), 'Payment recorded'); }}>
          <strong>Record a payment</strong>
          <div className="grid-2" style={{ marginTop: 10 }}>
            <div className="field"><label htmlFor="pa">Amount (ETB)</label>
              <input id="pa" className="input" type="number" min="0" step="any" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} required /></div>
            <div className="field"><label htmlFor="pm">Method</label>
              <select id="pm" className="input" value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>
                {METHODS.map((m) => <option key={m} value={m}>{pretty(m)}</option>)}
              </select></div>
          </div>
          <div className="field"><label htmlFor="pr">Reference (optional)</label>
            <input id="pr" className="input" value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} maxLength={100} /></div>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving...' : 'Save payment'}</button>
        </form>
      )}
    </Modal>
  );
}

/* ------------------------------- page ------------------------------- */
export default function Sales() {
  const { has } = useAuth();
  const toast = useToast();
  const can = { create: has('sales', 'CREATE'), edit: has('sales', 'EDIT'), approve: has('sales', 'APPROVE') };
  const [tab, setTab] = useState('orders');
  const [sum, setSum] = useState({});

  const [rows, setRows] = useState([]); const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const [page, setPage] = useState(1); const [status, setStatus] = useState('');
  const [search, setSearch] = useState(''); const [q, setQ] = useState('');

  const [irows, setIrows] = useState([]); const [imeta, setImeta] = useState(null);
  const [iload, setIload] = useState(true); const [ierr, setIerr] = useState('');
  const [ipage, setIpage] = useState(1); const [istatus, setIstatus] = useState('');

  const [newOrder, setNewOrder] = useState(false);
  const [detail, setDetail] = useState(null);
  const [invDetail, setInvDetail] = useState(null);

  const loadSum = useCallback(() => { api.get('/sales-summary').then((r) => setSum(r.data.data)).catch(() => {}); }, []);
  const loadOrders = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const r = await api.get('/sales/orders', { params: { page, limit: 15, status: status || undefined, search: q || undefined } });
      setRows(r.data.data); setMeta(r.data.meta);
    } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
  }, [page, status, q]);
  const loadInvoices = useCallback(async () => {
    setIload(true); setIerr('');
    try {
      const r = await api.get('/sales/invoices', { params: { page: ipage, limit: 15, status: istatus || undefined } });
      setIrows(r.data.data); setImeta(r.data.meta);
    } catch (e) { setIerr(errMsg(e)); } finally { setIload(false); }
  }, [ipage, istatus]);

  useEffect(() => { loadSum(); }, [loadSum]);
  useEffect(() => { loadOrders(); }, [loadOrders]);
  useEffect(() => { if (tab === 'invoices') loadInvoices(); }, [tab, loadInvoices]);

  const reloadAll = () => { loadSum(); loadOrders(); if (tab === 'invoices') loadInvoices(); };
  const refreshOrder = async (o) => {
    try {
      const r = await api.get('/sales/orders', { params: { search: o.number, limit: 5 } });
      const f = (r.data.data || []).find((x) => x.id === o.id);
      if (f) setDetail(f);
    } catch (e) { toast.error(errMsg(e)); }
    reloadAll();
  };
  const refreshInvoice = async (i) => {
    try {
      const r = await api.get('/sales/invoices', { params: { search: i.number, limit: 5 } });
      const f = (r.data.data || []).find((x) => x.id === i.id);
      if (f) setInvDetail(f);
    } catch (e) { toast.error(errMsg(e)); }
    reloadAll();
  };
  const openInvoiceByNumber = async (number) => {
    try {
      const r = await api.get('/sales/invoices', { params: { search: number, limit: 5 } });
      const f = (r.data.data || []).find((x) => x.number === number);
      if (f) { setDetail(null); setTab('invoices'); setInvDetail(f); }
    } catch (e) { toast.error(errMsg(e)); }
  };
  const submitSearch = (e) => { e.preventDefault(); setPage(1); setQ(search.trim()); };

  return (
    <div className="sales">
      <div className="page-head">
        <div><h1>Sales</h1><p className="muted" style={{ margin: 0 }}>Orders, invoices and payments.</p></div>
        {can.create && <button className="btn btn-primary" onClick={() => setNewOrder(true)}><FiPlus /> New order</button>}
      </div>

      <div className="fx-grid">
        <StatCard icon={Clock} label="Pending approval" value={sum.pending || 0} delay={0.02} />
        <StatCard icon={ShoppingCart} label="Open orders" value={sum.openOrders || 0} delay={0.08} />
        <StatCard icon={TrendingUp} label="Sales this month" value={sum.monthSales || 0} prefix="ETB " delay={0.14} />
        <StatCard icon={Wallet} label="Receivables" value={sum.receivables || 0} prefix="ETB " delay={0.2} />
      </div>
      {sum.overdueCount > 0 && <p className="muted" style={{ marginTop: -6 }}>{sum.overdueCount} overdue invoice{sum.overdueCount > 1 ? 's' : ''}.</p>}

      <div className="so-tabs">
        <button className={`so-tab ${tab === 'orders' ? 'active' : ''}`} onClick={() => setTab('orders')}>Orders</button>
        <button className={`so-tab ${tab === 'invoices' ? 'active' : ''}`} onClick={() => setTab('invoices')}>Invoices</button>
      </div>

      {tab === 'orders' && (
        <div className="card">
          <form className="toolbar" onSubmit={submitSearch}>
            <input className="input" style={{ maxWidth: 240 }} placeholder="Search order number" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search" />
            <select className="input" style={{ maxWidth: 190 }} value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }} aria-label="Status">
              <option value="">All statuses</option>
              {['REQUESTED', 'APPROVED', 'IN_PRODUCTION', 'READY', 'SHIPPED', 'DELIVERED', 'CANCELLED'].map((s) => <option key={s} value={s}>{pretty(s)}</option>)}
            </select>
            <button className="btn"><FiSearch /> Search</button>
          </form>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Order</th><th>Date</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th><th>Invoice</th><th /></tr></thead>
              <tbody>
                {loading || error || !rows.length ? (
                  <TableState cols={8} loading={loading} error={error} onRetry={loadOrders} emptyText="No orders yet. Click New order." />
                ) : rows.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.number}</strong></td>
                    <td className="muted">{fd(r.orderDate)}</td>
                    <td>{r.party ? r.party.name : '-'}<br /><span className="muted">{r.partyType}</span></td>
                    <td>{r.items.length}</td>
                    <td>{etb(r.total)}</td>
                    <td><Pill s={r.status} /></td>
                    <td className="muted">{r.invoices.some((i) => i.status !== 'VOID') ? 'Yes' : '-'}</td>
                    <td><button className="btn btn-sm" title="Open" onClick={() => setDetail(r)}><FiEye /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination meta={meta} onPage={setPage} />
        </div>
      )}

      {tab === 'invoices' && (
        <div className="card">
          <div className="toolbar">
            <select className="input" style={{ maxWidth: 200 }} value={istatus} onChange={(e) => { setIpage(1); setIstatus(e.target.value); }} aria-label="Invoice status">
              <option value="">All statuses</option>
              {['DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'VOID'].map((s) => <option key={s} value={s}>{pretty(s)}</option>)}
            </select>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Invoice</th><th>Customer</th><th>Issued</th><th>Due</th><th>Total</th><th>Balance</th><th>Status</th><th /></tr></thead>
              <tbody>
                {iload || ierr || !irows.length ? (
                  <TableState cols={8} loading={iload} error={ierr} onRetry={loadInvoices} emptyText="No invoices yet. Create one from an approved order." />
                ) : irows.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.number}</strong>{r.order && <><br /><span className="muted">{r.order}</span></>}</td>
                    <td>{r.party ? r.party.name : '-'}</td>
                    <td className="muted">{r.status === 'DRAFT' ? '-' : fd(r.issueDate)}</td>
                    <td className="muted">{r.status === 'DRAFT' ? '-' : fd(r.dueDate)}</td>
                    <td>{etb(r.total)}</td>
                    <td>{etb(r.outstanding)}</td>
                    <td><Pill s={invStatus(r)} /></td>
                    <td><button className="btn btn-sm" title="Open" onClick={() => setInvDetail(r)}><FiEye /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination meta={imeta} onPage={setIpage} />
        </div>
      )}

      {newOrder && <NewOrder onClose={() => setNewOrder(false)} onCreated={() => { setNewOrder(false); reloadAll(); }} />}
      {detail && <OrderDetail order={detail} can={can} onClose={() => setDetail(null)} onChanged={refreshOrder} onOpenInvoice={openInvoiceByNumber} />}
      {invDetail && <InvoiceDetail inv={invDetail} can={can} onClose={() => setInvDetail(null)} onChanged={refreshInvoice} />}
    </div>
  );
}