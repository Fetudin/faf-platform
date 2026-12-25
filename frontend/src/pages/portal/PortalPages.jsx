import { useEffect, useState } from 'react';
import api, { errMsg } from '../../services/api';
import { uploadFile } from '../../services/upload';
import { useToast } from '../../components/common/Toast';
import Modal from '../../components/common/Modal';
import Pagination from '../../components/common/Pagination';
import { money, day, nm, Status } from '../erp/ErpList';

function useGet(url, params) {
  const [s, setS] = useState({ data: null, meta: null, loading: true, error: '' });
  const [n, setN] = useState(0);
  const key = JSON.stringify(params || {});
  useEffect(() => {
    let off = false;
    setS((x) => ({ ...x, loading: true, error: '' }));
    api.get(url, { params })
      .then((r) => { if (!off) setS({ data: r.data.data, meta: r.data.meta || null, loading: false, error: '' }); })
      .catch((e) => { if (!off) setS({ data: null, meta: null, loading: false, error: errMsg(e) }); });
    return () => { off = true; };
    // eslint-disable-next-line
  }, [url, key, n]);
  return { ...s, reload: () => setN((v) => v + 1) };
}
const Head = ({ title, sub, right }) => <div className="page-head"><div><h1>{title}</h1>{sub && <p className="muted" style={{ margin: 0 }}>{sub}</p>}</div>{right}</div>;
const Wait = ({ s }) => (s.loading ? <div className="card muted">Loading...</div> : s.error ? <div className="card"><div className="form-error">{s.error} <button className="btn btn-sm" onClick={s.reload}>Retry</button></div></div> : null);
const Stat = ({ label, value }) => <div className="card" style={{ marginBottom: 0 }}><div className="muted">{label}</div><h2 style={{ margin: '4px 0 0' }}>{value}</h2></div>;

// ---------------- dashboard ----------------
export function PortalDashboard() {
  const s = useGet('/portal/dashboard');
  if (s.loading || s.error) return <Wait s={s} />;
  const d = s.data;
  const max = Math.max(1, ...d.monthly.map((m) => m.amount));
  return (
    <>
      <Head title={d.distributor.name} sub={`Code ${d.distributor.code} · Price tier ${d.distributor.tier || '-'}`} />
      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', marginBottom: 16 }}>
        <Stat label="Total purchases" value={money(d.totalPurchases)} />
        <Stat label="Outstanding balance" value={money(d.outstanding)} />
        <Stat label="Credit limit" value={d.creditLimit ? money(d.creditLimit) : 'No limit'} />
        <Stat label="Available credit" value={d.availableCredit === null ? '-' : money(d.availableCredit)} />
        <Stat label="Open orders" value={d.openOrders} />
      </div>
      <div className="card">
        <h2>Monthly purchases (last 6 months)</h2>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', height: 180 }}>
          {d.monthly.map((m) => (
            <div key={m.month} style={{ flex: 1, textAlign: 'center' }} title={`${m.units} units`}>
              <div className="muted" style={{ fontSize: 11 }}>{m.amount ? Math.round(m.amount).toLocaleString() : ''}</div>
              <div style={{ height: `${Math.max(4, (m.amount / max) * 130)}px`, background: 'var(--primary)', borderRadius: 6 }} />
              <div className="muted" style={{ fontSize: 12 }}>{m.month.slice(5)}/{m.month.slice(2, 4)}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="card">
        <h2>Recent orders</h2>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Order</th><th>Date</th><th>Total</th><th>Status</th></tr></thead>
          <tbody>{d.recentOrders.length === 0 ? <tr><td colSpan={4} className="state-cell">No orders yet. Use Catalog &amp; order to place the first one.</td></tr>
            : d.recentOrders.map((o) => <tr key={o.id}><td>{o.number}</td><td>{day(o.date)}</td><td>{money(o.total)}</td><td><Status v={o.status} /></td></tr>)}</tbody>
        </table></div>
      </div>
    </>
  );
}

// ---------------- catalog and cart ----------------
const AVAIL = { IN_STOCK: ['green', 'In stock'], LOW: ['blue', 'Low stock'], OUT: ['red', 'Out of stock'] };
export function PortalCatalog() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const s = useGet('/portal/products', { limit: 100, search: q || undefined });
  const [cart, setCart] = useState({});
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const rows = s.data || [];
  const lines = rows.filter((r) => cart[r.id] > 0);
  const net = lines.reduce((t, r) => t + r.price * cart[r.id], 0);
  const setQty = (id, v) => setCart((c) => ({ ...c, [id]: Math.max(0, Number(v) || 0) }));

  const place = async () => {
    setBusy(true);
    try {
      const r = await api.post('/portal/orders', { notes: notes || undefined, items: lines.map((l) => ({ productId: l.id, quantity: cart[l.id] })) });
      toast.success(`Order ${r.data.data.number} sent. Total ${money(r.data.data.total)}`);
      setCart({}); setNotes('');
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <>
      <Head title="Catalog & order" sub="Prices are your tier prices, before VAT. Stock status shows released stock only." />
      <form className="toolbar" onSubmit={(e) => { e.preventDefault(); setQ(search.trim()); }}>
        <input className="input" style={{ maxWidth: 280 }} placeholder="Search products" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className="btn">Search</button>
      </form>
      <Wait s={s} />
      {!s.loading && !s.error && (
        <div className="card">
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Code</th><th>Product</th><th>Price</th><th>Availability</th><th style={{ width: 110 }}>Quantity</th></tr></thead>
            <tbody>{rows.length === 0 ? <tr><td colSpan={5} className="state-cell">No products found.</td></tr> : rows.map((r) => (
              <tr key={r.id}><td>{r.sku}</td><td>{nm(r.name)}<br /><span className="muted">{nm(r.category)}</span></td><td>{money(r.price)} / {r.unit}</td>
                <td><span className={`badge ${AVAIL[r.availability][0]}`}>{AVAIL[r.availability][1]}</span></td>
                <td><input className="input" type="number" min="0" value={cart[r.id] || ''} placeholder="0" onChange={(e) => setQty(r.id, e.target.value)} /></td></tr>
            ))}</tbody>
          </table></div>
        </div>
      )}
      {lines.length > 0 && (
        <div className="card">
          <h2>Your order ({lines.length} product{lines.length > 1 ? 's' : ''})</h2>
          <p>Subtotal {money(net)} · VAT 15% {money(net * 0.15)} · <strong>Estimated total {money(net * 1.15)}</strong></p>
          <p className="muted">FAF confirms the final total when the order is approved.</p>
          <div className="field"><label>Note for FAF (optional)</label><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
          <button className="btn btn-primary" disabled={busy} onClick={place}>{busy ? 'Sending...' : 'Place order'}</button>
        </div>
      )}
    </>
  );
}

// ---------------- orders with timeline ----------------
export function PortalOrders() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const s = useGet('/portal/orders', { page, limit: 15 });
  const [view, setView] = useState(null);
  const call = async (path, ok) => {
    try { await api.post(path); toast.success(ok); setView(null); s.reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <>
      <Head title="My orders" sub="Requested, approved, in production, shipped, delivered." />
      <Wait s={s} />
      {!s.loading && !s.error && (
        <div className="card">
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Order</th><th>Date</th><th>Items</th><th>Total</th><th>Status</th><th /></tr></thead>
            <tbody>{(s.data || []).length === 0 ? <tr><td colSpan={6} className="state-cell">No orders yet.</td></tr> : s.data.map((o) => (
              <tr key={o.id}><td>{o.number}</td><td>{day(o.date)}</td><td>{o.items.length}</td><td>{money(o.total)}</td><td><Status v={o.status} /></td>
                <td><div className="row-actions"><button className="btn btn-sm btn-primary" onClick={() => setView(o)}>Track</button>
                  <button className="btn btn-sm" onClick={() => call(`/portal/orders/${o.id}/reorder`, 'Reorder placed')}>Reorder</button></div></td></tr>
            ))}</tbody>
          </table></div>
          <Pagination meta={s.meta} onPage={setPage} />
        </div>
      )}
      {view && (
        <Modal title={`Order ${view.number}`} wide onClose={() => setView(null)}
          footer={<>{view.status === 'REQUESTED' && <button className="btn btn-danger" onClick={() => call(`/portal/orders/${view.id}/cancel`, 'Order cancelled')}>Cancel order</button>}<button className="btn" onClick={() => setView(null)}>Close</button></>}>
          <h2>Progress</h2>
          <ol style={{ paddingLeft: 18 }}>{view.timeline.map((t, i) => <li key={i}><Status v={t.status} /> <span className="muted">{new Date(t.at).toLocaleString()} {t.note || ''}</span></li>)}</ol>
          <h2>Items</h2>
          <table className="table"><thead><tr><th>Product</th><th>Qty</th><th>Unit price</th></tr></thead>
            <tbody>{view.items.map((i, k) => <tr key={k}><td>{i.sku} {nm(i.name)}</td><td>{i.quantity}</td><td>{money(i.unitPrice)}</td></tr>)}</tbody></table>
          <p>Subtotal {money(view.subtotal)} · VAT {money(view.vat)} · <strong>Total {money(view.total)}</strong></p>
          {view.invoices.length > 0 && <p>Invoice: {view.invoices.map((i) => i.number).join(', ')}</p>}
        </Modal>
      )}
    </>
  );
}

// ---------------- company profile ----------------
export function PortalProfile() {
  const toast = useToast();
  const s = useGet('/portal/profile');
  const [f, setF] = useState(null);
  useEffect(() => { if (s.data) setF({ contactName: s.data.contactName || '', phone: s.data.phone || '', address: s.data.address || '', city: s.data.city || '' }); }, [s.data]);
  if (s.loading || s.error || !f) return <Wait s={s} />;
  const p = s.data;
  const save = async (e) => {
    e.preventDefault();
    const body = {};
    Object.entries(f).forEach(([k, v]) => { if (String(v).trim()) body[k] = String(v).trim(); });
    try { await api.patch('/portal/profile', body); toast.success('Saved'); } catch (err) { toast.error(errMsg(err)); }
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <Head title="Company profile" sub={`${p.name} · ${p.code} · Tier ${p.tier || '-'} · TIN ${p.tin || '-'}`} />
      <form className="card" style={{ maxWidth: 640 }} onSubmit={save}>
        <div className="grid-2">
          <div className="field"><label>Contact person</label><input className="input" value={f.contactName} onChange={set('contactName')} /></div>
          <div className="field"><label>Phone (+251...)</label><input className="input" value={f.phone} onChange={set('phone')} /></div>
          <div className="field"><label>City</label><input className="input" value={f.city} onChange={set('city')} /></div>
          <div className="field"><label>Address</label><input className="input" value={f.address} onChange={set('address')} /></div>
        </div>
        <button className="btn btn-primary">Save</button>
      </form>
    </>
  );
}

// ---------------- request chat (portal and staff inbox) ----------------
const TYPES = ['NEW_ORDER', 'RETURN', 'COMPLAINT', 'PRICE_QUOTE', 'SAMPLE', 'SUPPORT'];
export function RequestsPage({ mode }) {
  const staff = mode === 'staff';
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const s = useGet(staff ? '/requests' : '/portal/requests', { page, limit: 15, status: status || undefined });
  const [open, setOpen] = useState(null);
  const [text, setText] = useState('');
  const [nu, setNu] = useState(null);
  const [busy, setBusy] = useState(false);

  const openThread = async (r) => {
    try { setOpen((await api.get(`${staff ? '/requests' : '/portal/requests'}/${r.id}`)).data.data); setText(''); } catch (e) { toast.error(errMsg(e)); }
  };
  const run = async (fn, ok) => {
    setBusy(true);
    try { await fn(); if (ok) toast.success(ok); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const reply = () => run(async () => {
    await api.post(`${staff ? `/requests/${open.id}/reply` : `/portal/requests/${open.id}/messages`}`, { body: text });
    await openThread(open); s.reload();
  });
  const decide = (what) => run(async () => { await api.post(`/requests/${open.id}/${what}`, text ? { comment: text } : {}); setOpen(null); s.reload(); }, 'Done');
  const create = () => run(async () => {
    await api.post('/portal/requests', { type: nu.type, subject: nu.subject, body: nu.body, attachments: nu.files });
    setNu(null); s.reload();
  }, 'Request sent');
  const attach = async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    setBusy(true);
    try { const url = await uploadFile(file, 'document'); setNu((v) => ({ ...v, files: [...v.files, url] })); } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };
  const closed = open && ['CLOSED', 'APPROVED', 'REJECTED'].includes(open.status);

  return (
    <>
      <Head title={staff ? 'Distributor requests' : 'My requests'} sub={staff ? 'Orders, returns, complaints, quotes and samples from distributors.' : 'Send a request to FAF and follow the conversation.'}
        right={!staff && <button className="btn btn-primary" onClick={() => setNu({ type: 'PRICE_QUOTE', subject: '', body: '', files: [] })}>New request</button>} />
      <div className="toolbar">
        <select className="input" style={{ maxWidth: 180 }} value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }}>
          <option value="">All statuses</option>{['OPEN', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'CLOSED'].map((x) => <option key={x}>{x}</option>)}
        </select>
      </div>
      <Wait s={s} />
      {!s.loading && !s.error && (
        <div className="card">
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Number</th>{staff && <th>Distributor</th>}<th>Type</th><th>Subject</th><th>Updated</th><th>Status</th></tr></thead>
            <tbody>{(s.data || []).length === 0 ? <tr><td colSpan={6} className="state-cell">Nothing here yet.</td></tr> : s.data.map((r) => (
              <tr key={r.id} className="clickable" onClick={() => openThread(r)}><td>{r.number}</td>{staff && <td>{r.distributor}</td>}<td>{r.type.replace('_', ' ')}</td><td>{r.subject}</td><td>{day(r.updatedAt)}</td><td><Status v={r.status} /></td></tr>
            ))}</tbody>
          </table></div>
          <Pagination meta={s.meta} onPage={setPage} />
        </div>
      )}

      {open && (
        <Modal title={`${open.number}: ${open.subject}`} wide onClose={() => setOpen(null)}
          footer={<>
            {staff && !closed && <>
              <button className="btn" disabled={busy} onClick={() => run(async () => { await api.post(`/requests/${open.id}/assign`); await openThread(open); s.reload(); }, 'Assigned to you')}>Assign to me</button>
              <button className="btn btn-primary" disabled={busy} onClick={() => decide('approve')}>Approve</button>
              <button className="btn btn-danger" disabled={busy} onClick={() => decide('reject')}>Reject</button>
              <button className="btn" disabled={busy} onClick={() => decide('close')}>Close</button></>}
            <button className="btn" onClick={() => setOpen(null)}>Done</button></>}>
          <p><Status v={open.status} /> <span className="muted">{open.type.replace('_', ' ')}{open.distributor ? ` · ${open.distributor}` : ''}</span></p>
          <div style={{ background: 'var(--bg-muted)', padding: 12, borderRadius: 8, marginBottom: 12, whiteSpace: 'pre-wrap' }}>{open.body}</div>
          {(open.attachments || []).map((u) => <div key={u}><a href={u} target="_blank" rel="noreferrer">Attachment</a></div>)}
          <div style={{ margin: '12px 0' }}>{(open.messages || []).map((m) => (
            <div key={m.id} style={{ margin: '8px 0', textAlign: m.fromStaff === staff ? 'right' : 'left' }}>
              <div className="muted" style={{ fontSize: 12 }}>{m.by} · {new Date(m.createdAt).toLocaleString()}</div>
              <div style={{ display: 'inline-block', maxWidth: '85%', textAlign: 'left', padding: '8px 12px', borderRadius: 10, whiteSpace: 'pre-wrap', background: m.fromStaff === staff ? 'var(--primary-light)' : 'var(--bg-muted)' }}>{m.body}</div>
            </div>))}</div>
          {!closed || !staff ? null : null}
          {open.status !== 'CLOSED' && (
            <div className="field"><label>{staff ? 'Message (also used as the comment when you approve, reject or close)' : 'Reply'}</label>
              <textarea className="input" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
              <div><button className="btn btn-primary btn-sm" style={{ marginTop: 8 }} disabled={busy || !text.trim()} onClick={reply}>Send message</button></div></div>
          )}
        </Modal>
      )}

      {nu && (
        <Modal title="New request" onClose={() => setNu(null)}
          footer={<><button className="btn" onClick={() => setNu(null)}>Cancel</button><button className="btn btn-primary" disabled={busy || nu.subject.trim().length < 3 || nu.body.trim().length < 3} onClick={create}>{busy ? 'Please wait...' : 'Send'}</button></>}>
          <div className="field"><label>Type</label><select className="input" value={nu.type} onChange={(e) => setNu({ ...nu, type: e.target.value })}>{TYPES.map((t) => <option key={t} value={t}>{t.replace('_', ' ')}</option>)}</select></div>
          <div className="field"><label>Subject</label><input className="input" value={nu.subject} onChange={(e) => setNu({ ...nu, subject: e.target.value })} /></div>
          <div className="field"><label>Details</label><textarea className="input" rows={4} value={nu.body} onChange={(e) => setNu({ ...nu, body: e.target.value })} /></div>
          <div className="field"><label>Attachments (PDF or Word, up to 5)</label><input type="file" accept=".pdf,.doc,.docx" onChange={attach} disabled={busy || nu.files.length >= 5} />
            <span className="hint">{nu.files.length} file(s) attached</span></div>
        </Modal>
      )}
    </>
  );
}