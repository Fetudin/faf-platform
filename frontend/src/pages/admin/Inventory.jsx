import { useCallback, useEffect, useMemo, useState } from 'react';
import { Package, Boxes, AlertTriangle, Activity } from 'lucide-react';
import { FiPlus, FiSearch, FiArrowDownLeft, FiArrowUpRight, FiRepeat, FiSliders, FiEdit2 } from 'react-icons/fi';
import api, { errMsg } from '../../services/api';
import { fetchAll, label, fq } from '../../services/inv';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/common/Toast';
import Modal from '../../components/common/Modal';
import Pagination from '../../components/common/Pagination';
import TableState from '../../components/common/TableState';
import GlassCard from '../../components/fx/GlassCard';
import StatCard from '../../components/fx/StatCard';
import '../../styles/dashboard-theme.css';
import '../../styles/inventory.css';

const PAGE = 15;
const TYPE_CLS = { IN: 'green', OUT: 'red', TRANSFER: 'blue' };
const KIND = { RAW_MATERIAL: 'Raw material', FINISHED_GOOD: 'Finished good', SPARE_PART: 'Spare part' };
const TITLES = {
  IN: 'Stock in (receive)', OUT: 'Stock out (issue)', TRANSFER: 'Transfer between warehouses',
  ADJUST: 'Stock adjustment', MIN: 'Minimum stock level',
};
const isLow = (p) => p.minStockLevel > 0 && p.onHand <= p.minStockLevel;
const blankMove = (mode, p) => ({
  mode, productId: p ? p.id : '', warehouseId: '', toWarehouseId: '', quantity: '', unitCost: '', batchNo: '',
  direction: 'DECREASE', text: '', minStockLevel: p ? String(p.minStockLevel) : '',
});
const blankItem = { sku: '', name: '', nameAm: '', kind: 'FINISHED_GOOD', unit: 'pcs', minStockLevel: '0', costPrice: '0', basePrice: '0', trackBatch: false };
const meta = (page, total) => ({ page, limit: PAGE, total, totalPages: Math.max(1, Math.ceil(total / PAGE)) });

export default function Inventory() {
  const { has } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState('items');
  const [products, setProducts] = useState([]);
  const [levels, setLevels] = useState([]);
  const [whs, setWhs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('');
  const [low, setLow] = useState(false);
  const [page, setPage] = useState(1);
  const [lsearch, setLsearch] = useState('');
  const [lpage, setLpage] = useState(1);

  const [mrows, setMrows] = useState([]);
  const [mmeta, setMmeta] = useState(null);
  const [mload, setMload] = useState(true);
  const [merr, setMerr] = useState('');
  const [mpage, setMpage] = useState(1);

  const [mv, setMv] = useState(null);
  const [item, setItem] = useState(null);
  const [wf, setWf] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [p, l, w] = await Promise.all([
        fetchAll('/inventory/products'), fetchAll('/inventory/stock'), api.get('/lookup/warehouses'),
      ]);
      setProducts(p); setLevels(l); setWhs(w.data.data || []);
    } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
  }, []);
  const loadMoves = useCallback(async () => {
    setMload(true); setMerr('');
    try {
      const r = await api.get('/inventory/stock/movements', { params: { page: mpage, limit: PAGE } });
      setMrows(r.data.data); setMmeta(r.data.meta);
    } catch (e) { setMerr(errMsg(e)); } finally { setMload(false); }
  }, [mpage]);

  useEffect(() => { loadAll(); }, [loadAll]);
  useEffect(() => { if (tab === 'movements') loadMoves(); }, [tab, loadMoves]);

  const stats = useMemo(() => ({
    items: products.length,
    value: Math.round(products.reduce((a, p) => a + p.onHand * p.costPrice, 0)),
    low: products.filter(isLow).length,
  }), [products]);

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    return products
      .filter((p) => (!kind || p.kind === kind) && (!low || isLow(p))
        && (!s || p.sku.toLowerCase().includes(s) || label(p.name).toLowerCase().includes(s)))
      .sort((a, b) => (isLow(b) ? 1 : 0) - (isLow(a) ? 1 : 0) || a.sku.localeCompare(b.sku));
  }, [products, search, kind, low]);
  const pageRows = filtered.slice((page - 1) * PAGE, page * PAGE);

  const lfiltered = useMemo(() => {
    const s = lsearch.trim().toLowerCase();
    return levels.filter((l) => !s || `${l.sku} ${label(l.name)} ${l.warehouse} ${l.batchNo || ''}`.toLowerCase().includes(s));
  }, [levels, lsearch]);
  const lrows = lfiltered.slice((lpage - 1) * PAGE, lpage * PAGE);

  const whCards = useMemo(() => {
    const cost = new Map(products.map((p) => [p.id, p.costPrice]));
    return whs.map((w) => {
      const ls = levels.filter((l) => l.warehouse === w.code);
      return {
        ...w, items: new Set(ls.map((l) => l.productId)).size,
        units: ls.reduce((a, l) => a + l.quantity, 0),
        value: Math.round(ls.reduce((a, l) => a + l.quantity * (cost.get(l.productId) || 0), 0)),
      };
    });
  }, [whs, levels, products]);

  const selProduct = mv && products.find((p) => p.id === mv.productId);
  const canMove = has('inventory', 'CREATE');
  const canEdit = has('inventory', 'EDIT');
  const setM = (k) => (e) => setMv({ ...mv, [k]: e.target.value });
  const setI = (k) => (e) => setItem({ ...item, [k]: e.target.value });

  const saveMove = async (e) => {
    e.preventDefault();
    const m = mv; const n = Number;
    setSaving(true);
    try {
      if (m.mode === 'IN') {
        await api.post('/inventory/stock/in', {
          productId: m.productId, warehouseId: m.warehouseId, quantity: n(m.quantity),
          ...(m.unitCost !== '' ? { unitCost: n(m.unitCost) } : {}),
          ...(m.batchNo ? { batchNo: m.batchNo } : {}), ...(m.text ? { note: m.text } : {}),
        });
      } else if (m.mode === 'OUT') {
        await api.post('/inventory/stock/out', {
          productId: m.productId, warehouseId: m.warehouseId, quantity: n(m.quantity), ...(m.text ? { note: m.text } : {}),
        });
      } else if (m.mode === 'TRANSFER') {
        await api.post('/inventory/stock/transfer', {
          productId: m.productId, fromWarehouseId: m.warehouseId, toWarehouseId: m.toWarehouseId,
          quantity: n(m.quantity), ...(m.text ? { note: m.text } : {}),
        });
      } else if (m.mode === 'ADJUST') {
        await api.post('/inventory/stock/adjust', {
          productId: m.productId, warehouseId: m.warehouseId, quantity: n(m.quantity), direction: m.direction, reason: m.text,
        });
      } else {
        await api.patch(`/inventory/products/${m.productId}`, { minStockLevel: n(m.minStockLevel) });
      }
      toast.success('Saved');
      setMv(null); loadAll(); if (tab === 'movements') loadMoves();
    } catch (err) { toast.error(errMsg(err)); } finally { setSaving(false); }
  };

  const saveItem = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/inventory/products', {
        sku: item.sku.trim(), name: item.name.trim(), ...(item.nameAm.trim() ? { nameAm: item.nameAm.trim() } : {}),
        kind: item.kind, unit: item.unit.trim() || 'pcs', trackBatch: !!item.trackBatch,
        minStockLevel: Number(item.minStockLevel || 0), costPrice: Number(item.costPrice || 0), basePrice: Number(item.basePrice || 0),
      });
      toast.success('Item created');
      setItem(null); loadAll();
    } catch (err) { toast.error(errMsg(err)); } finally { setSaving(false); }
  };

  const saveWh = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/inventory/warehouses', { code: wf.code.trim(), name: wf.name.trim(), ...(wf.location.trim() ? { location: wf.location.trim() } : {}) });
      toast.success('Warehouse created');
      setWf(null); loadAll();
    } catch (err) { toast.error(errMsg(err)); } finally { setSaving(false); }
  };

  return (
    <div className="inv">
      <div className="page-head">
        <div><h1>Inventory</h1><p className="muted" style={{ margin: 0 }}>Items, stock by location, movements and warehouses.</p></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {canMove && <button className="btn" onClick={() => setItem({ ...blankItem })}><FiPlus /> New item</button>}
          {canMove && <button className="btn btn-primary" onClick={() => setMv(blankMove('IN'))}><FiArrowDownLeft /> Stock in</button>}
          {canMove && <button className="btn" onClick={() => setMv(blankMove('OUT'))}><FiArrowUpRight /> Stock out</button>}
          {canMove && <button className="btn" onClick={() => setMv(blankMove('TRANSFER'))}><FiRepeat /> Transfer</button>}
        </div>
      </div>

      <div className="fx-grid">
        <StatCard icon={Package} label="Items" value={stats.items} delay={0.02} />
        <StatCard icon={Boxes} label="Stock value" value={stats.value} prefix="ETB " delay={0.08} />
        <StatCard icon={AlertTriangle} label="Low stock items" value={stats.low} delay={0.14} />
        <StatCard icon={Activity} label="Warehouses" value={whs.length} delay={0.2} />
      </div>

      <div className="inv-tabs">
        {[['items', 'Items'], ['locations', 'By location'], ['movements', 'Movements'], ['warehouses', 'Warehouses']].map(([k, l]) => (
          <button key={k} className={`inv-tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {tab === 'items' && (
        <div className="card">
          <div className="toolbar">
            <input className="input" style={{ maxWidth: 260 }} placeholder="Search name or SKU" value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} aria-label="Search" />
            <select className="input" style={{ maxWidth: 170 }} value={kind} onChange={(e) => { setPage(1); setKind(e.target.value); }} aria-label="Kind">
              <option value="">All kinds</option>
              {Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <label className="check"><input type="checkbox" checked={low} onChange={(e) => { setPage(1); setLow(e.target.checked); }} /> Low stock only</label>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Item</th><th>On hand</th><th>Level</th><th>Value</th><th>Actions</th></tr></thead>
              <tbody>
                {loading || error || !pageRows.length ? (
                  <TableState cols={5} loading={loading} error={error} onRetry={loadAll} emptyText="No items yet. Click New item, then Stock in." />
                ) : pageRows.map((r) => {
                  const lw = isLow(r);
                  const pct = r.minStockLevel > 0 ? Math.min(100, (r.onHand / (r.minStockLevel * 2)) * 100) : 100;
                  return (
                    <tr key={r.id} className={lw ? 'inv-low' : ''}>
                      <td><strong>{label(r.name)}</strong><br /><span className="muted">{r.sku} · {KIND[r.kind]}</span></td>
                      <td><strong>{fq(r.onHand)}</strong> {r.unit}{lw && <span className="badge red" style={{ marginLeft: 6 }}>Low</span>}</td>
                      <td className="inv-level">
                        <div className={`bar ${lw ? 'low' : ''}`}><i style={{ width: pct + '%' }} /></div>
                        <span className="muted" style={{ fontSize: 11 }}>min {fq(r.minStockLevel)}</span>
                      </td>
                      <td>ETB {Math.round(r.onHand * r.costPrice).toLocaleString()}</td>
                      <td>
                        <div className="row-actions">
                          {canMove && <button className="btn btn-sm" title="Stock in" onClick={() => setMv(blankMove('IN', r))}><FiArrowDownLeft /></button>}
                          {canMove && <button className="btn btn-sm" title="Stock out" onClick={() => setMv(blankMove('OUT', r))}><FiArrowUpRight /></button>}
                          {canMove && <button className="btn btn-sm" title="Transfer" onClick={() => setMv(blankMove('TRANSFER', r))}><FiRepeat /></button>}
                          {canEdit && <button className="btn btn-sm" title="Adjust" onClick={() => setMv(blankMove('ADJUST', r))}><FiSliders /></button>}
                          {canEdit && <button className="btn btn-sm" title="Set minimum level" onClick={() => setMv(blankMove('MIN', r))}><FiEdit2 /></button>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination meta={meta(page, filtered.length)} onPage={setPage} />
        </div>
      )}

      {tab === 'locations' && (
        <div className="card">
          <div className="toolbar">
            <input className="input" style={{ maxWidth: 280 }} placeholder="Search item, warehouse or batch" value={lsearch} onChange={(e) => { setLpage(1); setLsearch(e.target.value); }} aria-label="Search" />
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Item</th><th>Warehouse</th><th>Batch</th><th>Quantity</th></tr></thead>
              <tbody>
                {loading || error || !lrows.length ? (
                  <TableState cols={4} loading={loading} error={error} onRetry={loadAll} emptyText="No stock yet. Use Stock in." />
                ) : lrows.map((l) => (
                  <tr key={l.id}>
                    <td><strong>{label(l.name)}</strong><br /><span className="muted">{l.sku}</span></td>
                    <td>{l.warehouse}<br /><span className="muted">{l.warehouseName}</span></td>
                    <td>{l.batchNo ? <>{l.batchNo} <span className={`badge ${l.batchStatus === 'RELEASED' ? 'green' : 'red'}`}>{l.batchStatus}</span></> : <span className="muted">-</span>}</td>
                    <td><strong>{fq(l.quantity)}</strong> {l.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination meta={meta(lpage, lfiltered.length)} onPage={setLpage} />
        </div>
      )}

      {tab === 'movements' && (
        <div className="card">
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>When</th><th>Type</th><th>Item</th><th>Qty</th><th>Route</th><th>Batch</th><th>By</th><th>Note</th></tr></thead>
              <tbody>
                {mload || merr || !mrows.length ? (
                  <TableState cols={8} loading={mload} error={merr} onRetry={loadMoves} emptyText="No movements yet." />
                ) : mrows.map((m) => (
                  <tr key={m.id}>
                    <td className="muted">{new Date(m.createdAt).toLocaleString()}</td>
                    <td><span className={`badge ${TYPE_CLS[m.type] || ''}`}>{m.type}</span></td>
                    <td><strong>{label(m.name)}</strong><br /><span className="muted">{m.sku}</span></td>
                    <td>{fq(m.quantity)} {m.unit}</td>
                    <td>{m.from || '-'} → {m.to || '-'}</td>
                    <td className="muted">{m.batchNo || '-'}</td>
                    <td>{m.by}</td>
                    <td className="muted">{m.note || ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination meta={mmeta} onPage={setMpage} />
        </div>
      )}

      {tab === 'warehouses' && (
        <>
          {canMove && (
            <div style={{ marginBottom: 14 }}>
              <button className="btn btn-primary" onClick={() => setWf({ code: '', name: '', location: '' })}><FiPlus /> New warehouse</button>
            </div>
          )}
          {!whCards.length && <div className="card muted">No warehouses yet. Create your first one.</div>}
          <div className="wh-grid">
            {whCards.map((w, i) => (
              <GlassCard key={w.id} delay={i * 0.05}>
                <div className="wh-code">{w.code}</div>
                <div className="wh-name">{w.name}</div>
                <div className="wh-meta">
                  <div><b>{w.items}</b><span>Items</span></div>
                  <div><b>{fq(w.units)}</b><span>Units</span></div>
                  <div><b>{(w.value / 1000).toFixed(0)}k</b><span>ETB</span></div>
                </div>
              </GlassCard>
            ))}
          </div>
        </>
      )}

      {mv && (
        <Modal title={TITLES[mv.mode]} onClose={() => setMv(null)}
          footer={<><button className="btn" onClick={() => setMv(null)}>Cancel</button><button className="btn btn-primary" form="mv-form" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button></>}>
          <form id="mv-form" onSubmit={saveMove}>
            <div className="field"><label htmlFor="mp">Item</label>
              <select id="mp" className="input" value={mv.productId} onChange={setM('productId')} required>
                <option value="">Select item</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.sku} · {label(p.name)}</option>)}
              </select>
            </div>

            {mv.mode === 'MIN' ? (
              <div className="field"><label htmlFor="mm">Minimum stock level</label>
                <input id="mm" className="input" type="number" min="0" step="any" value={mv.minStockLevel} onChange={setM('minStockLevel')} required />
                <span className="hint">You get a notification when stock falls to or below this.</span>
              </div>
            ) : (
              <>
                <div className="grid-2">
                  <div className="field"><label htmlFor="mw">{mv.mode === 'IN' ? 'Receive into' : mv.mode === 'TRANSFER' ? 'From warehouse' : mv.mode === 'OUT' ? 'Issue from' : 'Warehouse'}</label>
                    <select id="mw" className="input" value={mv.warehouseId} onChange={setM('warehouseId')} required>
                      <option value="">Select warehouse</option>
                      {whs.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}
                    </select>
                  </div>
                  {mv.mode === 'TRANSFER' && (
                    <div className="field"><label htmlFor="mt">To warehouse</label>
                      <select id="mt" className="input" value={mv.toWarehouseId} onChange={setM('toWarehouseId')} required>
                        <option value="">Select warehouse</option>
                        {whs.filter((w) => w.id !== mv.warehouseId).map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}
                      </select>
                    </div>
                  )}
                  {mv.mode === 'ADJUST' && (
                    <div className="field"><label htmlFor="md">Direction</label>
                      <select id="md" className="input" value={mv.direction} onChange={setM('direction')}>
                        <option value="DECREASE">Decrease (lost, damaged)</option>
                        <option value="INCREASE">Increase (found)</option>
                      </select>
                    </div>
                  )}
                  <div className="field"><label htmlFor="mq">Quantity</label>
                    <input id="mq" className="input" type="number" min="0" step="any" value={mv.quantity} onChange={setM('quantity')} required />
                  </div>
                </div>
                {mv.mode === 'IN' && (
                  <div className="grid-2">
                    <div className="field"><label htmlFor="mc">Unit cost (ETB, optional)</label>
                      <input id="mc" className="input" type="number" min="0" step="any" value={mv.unitCost} onChange={setM('unitCost')} />
                      <span className="hint">Updates the item's average cost.</span>
                    </div>
                    <div className="field"><label htmlFor="mb">Batch number{selProduct && selProduct.trackBatch ? ' (required)' : ' (optional)'}</label>
                      <input id="mb" className="input" value={mv.batchNo} onChange={setM('batchNo')} required={!!(selProduct && selProduct.trackBatch)} />
                    </div>
                  </div>
                )}
                <div className="field"><label htmlFor="mo">{mv.mode === 'ADJUST' ? 'Reason (required)' : 'Note (optional)'}</label>
                  <input id="mo" className="input" value={mv.text} onChange={setM('text')} required={mv.mode === 'ADJUST'} minLength={mv.mode === 'ADJUST' ? 3 : undefined} />
                </div>
              </>
            )}
          </form>
        </Modal>
      )}

      {item && (
        <Modal title="New item" onClose={() => setItem(null)}
          footer={<><button className="btn" onClick={() => setItem(null)}>Cancel</button><button className="btn btn-primary" form="it-form" disabled={saving}>{saving ? 'Saving...' : 'Create'}</button></>}>
          <form id="it-form" onSubmit={saveItem}>
            <div className="grid-2">
              <div className="field"><label htmlFor="isku">SKU</label><input id="isku" className="input" value={item.sku} onChange={setI('sku')} placeholder="e.g. TLT-100" required /></div>
              <div className="field"><label htmlFor="ik">Kind</label>
                <select id="ik" className="input" value={item.kind} onChange={setI('kind')}>
                  {Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select></div>
            </div>
            <div className="grid-2">
              <div className="field"><label htmlFor="in">Name (English)</label><input id="in" className="input" value={item.name} onChange={setI('name')} required /></div>
              <div className="field"><label htmlFor="ia">Name (Amharic, optional)</label><input id="ia" className="input" value={item.nameAm} onChange={setI('nameAm')} /></div>
            </div>
            <div className="grid-2">
              <div className="field"><label htmlFor="iu">Unit</label><input id="iu" className="input" value={item.unit} onChange={setI('unit')} /></div>
              <div className="field"><label htmlFor="im">Minimum stock level</label><input id="im" className="input" type="number" min="0" step="any" value={item.minStockLevel} onChange={setI('minStockLevel')} /></div>
            </div>
            <div className="grid-2">
              <div className="field"><label htmlFor="ic">Cost price (ETB)</label><input id="ic" className="input" type="number" min="0" step="any" value={item.costPrice} onChange={setI('costPrice')} /></div>
              <div className="field"><label htmlFor="ib">Selling base price (ETB)</label><input id="ib" className="input" type="number" min="0" step="any" value={item.basePrice} onChange={setI('basePrice')} /><span className="hint">Finished goods need a price above 0 to be sold.</span></div>
            </div>
            <label className="check"><input type="checkbox" checked={item.trackBatch} onChange={(e) => setItem({ ...item, trackBatch: e.target.checked })} /> Track batch numbers</label>
          </form>
        </Modal>
      )}

      {wf && (
        <Modal title="New warehouse" onClose={() => setWf(null)}
          footer={<><button className="btn" onClick={() => setWf(null)}>Cancel</button><button className="btn btn-primary" form="wh-form" disabled={saving}>{saving ? 'Saving...' : 'Create'}</button></>}>
          <form id="wh-form" onSubmit={saveWh}>
            <div className="grid-2">
              <div className="field"><label htmlFor="wc">Code</label><input id="wc" className="input" value={wf.code} placeholder="e.g. WH-01" onChange={(e) => setWf({ ...wf, code: e.target.value })} required /></div>
              <div className="field"><label htmlFor="wn">Name</label><input id="wn" className="input" value={wf.name} onChange={(e) => setWf({ ...wf, name: e.target.value })} required /></div>
            </div>
            <div className="field"><label htmlFor="wl">Location (optional)</label><input id="wl" className="input" value={wf.location} onChange={(e) => setWf({ ...wf, location: e.target.value })} /></div>
          </form>
        </Modal>
      )}
    </div>
  );
}