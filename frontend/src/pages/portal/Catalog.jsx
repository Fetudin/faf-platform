import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FiTrash2 } from 'react-icons/fi';
import api, { errMsg } from '../../services/api';
import { useToast } from '../../components/common/Toast';
import { etb } from '../../components/portal/ui';
import '../../styles/dashboard-theme.css';
import '../../styles/portal.css';

const AV = { IN_STOCK: 'In stock', LOW: 'Limited stock', OUT: 'Out of stock' };

export default function PortalCatalog() {
  const toast = useToast();
  const nav = useNavigate();
  const loc = useLocation();
  const [cat, setCat] = useState({ tier: null, items: [] });
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState({});
  const [cart, setCart] = useState({});
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get('/portal/catalog').then((r) => setCat(r.data.data)).catch((e) => setErr(errMsg(e))).finally(() => setLoading(false));
  }, []);

  // "Reorder" from the orders page sends the old lines here
  useEffect(() => {
    const re = loc.state && loc.state.reorder;
    if (!re || !cat.items.length) return;
    const next = {};
    re.forEach((r) => { if (cat.items.some((i) => i.productId === r.productId)) next[r.productId] = r.quantity; });
    setCart(next);
    nav(loc.pathname, { replace: true, state: null });
  }, [cat.items]); // eslint-disable-line

  const byId = useMemo(() => new Map(cat.items.map((i) => [i.productId, i])), [cat.items]);
  const shown = useMemo(() => {
    const s = search.trim().toLowerCase();
    return cat.items.filter((i) => !s || i.name.toLowerCase().includes(s) || i.sku.toLowerCase().includes(s) || (i.category || '').toLowerCase().includes(s));
  }, [cat.items, search]);
  const lines = Object.entries(cart).map(([productId, qty]) => ({ ...byId.get(productId), productId, qty })).filter((l) => l.sku);
  const subtotal = lines.reduce((a, l) => a + l.qty * l.unitPrice, 0);

  const add = (id) => {
    const n = Number(draft[id] || 1);
    if (!(n > 0)) return;
    setCart((c) => ({ ...c, [id]: (c[id] || 0) + n }));
  };
  const setQty = (id, v) => setCart((c) => ({ ...c, [id]: Number(v) }));
  const remove = (id) => setCart((c) => { const n = { ...c }; delete n[id]; return n; });

  const place = async () => {
    if (lines.some((l) => !(l.qty > 0))) return toast.error('Every quantity must be above 0');
    setSaving(true);
    try {
      const r = await api.post('/portal/orders', {
        items: lines.map((l) => ({ productId: l.productId, quantity: l.qty })),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      toast.success(`Order ${r.data.data.number} sent. We will confirm it shortly.`);
      nav('/app/portal/orders');
    } catch (e) { toast.error(errMsg(e)); } finally { setSaving(false); }
  };

  return (
    <div className="px">
      <div className="px-head">
        <h1 className="fx-title">Order <span className="fx-glow">products</span></h1>
        <div className="fx-sub">{cat.tier ? `Your ${cat.tier.name} prices (${cat.tier.discountPct}% off list price). ` : ''}VAT is added when the order is placed.</div>
      </div>

      <div className="px-shop">
        <div>
          <input className="input" style={{ maxWidth: 340 }} placeholder="Search products" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search products" />
          {loading && <p className="muted">Loading...</p>}
          {err && <p>{err}</p>}
          {!loading && !err && !shown.length && <p className="muted">No products available yet. Please contact us.</p>}
          <div className="px-prods" style={{ marginTop: 14 }}>
            {shown.map((p) => (
              <div key={p.productId} className="px-prod">
                <div className="px-img">{p.imageUrl ? <img src={p.imageUrl} alt="" loading="lazy" /> : p.name.charAt(0)}</div>
                <div className="px-pname">{p.name}</div>
                <small className="muted">{p.sku}{p.category ? ` · ${p.category}` : ''}</small>
                <div className="px-price">{etb(p.unitPrice)} <small className="muted">/ {p.unit}</small></div>
                <span className="px-st" data-s={p.availability} style={{ alignSelf: 'flex-start' }}>{AV[p.availability]}</span>
                <div className="px-add">
                  <input className="input" type="number" min="0" step="any" value={draft[p.productId] === undefined ? '1' : draft[p.productId]}
                    onChange={(e) => setDraft({ ...draft, [p.productId]: e.target.value })} aria-label={`Quantity of ${p.name}`} />
                  <button className="btn btn-primary" onClick={() => add(p.productId)}>Add</button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <aside className="px-cart">
          <h3>Your order</h3>
          {!lines.length && <p className="muted">Add products to start an order.</p>}
          {lines.map((l) => (
            <div key={l.productId} className="px-cline">
              <div>{l.name}<small>{etb(l.unitPrice)} x {l.qty} = {etb(l.unitPrice * l.qty)}</small></div>
              <input className="input" type="number" min="0" step="any" value={l.qty} onChange={(e) => setQty(l.productId, e.target.value)} aria-label="Quantity" />
              <button className="btn btn-sm btn-danger" onClick={() => remove(l.productId)} aria-label="Remove"><FiTrash2 /></button>
            </div>
          ))}
          {lines.length > 0 && (
            <>
              <div className="px-tot"><div className="big"><span>Subtotal</span><span>{etb(subtotal)}</span></div></div>
              <div className="field" style={{ marginTop: 12 }}><label htmlFor="pn">Notes (optional)</label>
                <input id="pn" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="Delivery instructions, etc." /></div>
              <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }} disabled={saving} onClick={place}>{saving ? 'Sending...' : 'Place order'}</button>
              <p className="hint">Your order is reviewed and approved by our team. You can cancel it until it is approved.</p>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}