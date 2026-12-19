import { useCallback, useEffect, useState } from 'react';
import { FiPlus, FiSearch, FiEdit2, FiKey } from 'react-icons/fi';
import api, { errMsg } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/common/Toast';
import Modal from '../../components/common/Modal';
import Pagination from '../../components/common/Pagination';
import TableState from '../../components/common/TableState';
import '../../styles/sales.css';

const etb = (n) => 'ETB ' + Number(n || 0).toLocaleString();
const EMPTY = {
  code: '', name: '', tin: '', contactName: '', phone: '', email: '', address: '', region: '', city: '',
  tierId: '', creditLimit: '', latitude: '', longitude: '', showOnMap: true, isActive: true,
};

function buildBody(f, edit) {
  const b = { name: f.name.trim(), showOnMap: !!f.showOnMap };
  ['tin', 'contactName', 'phone', 'email', 'address', 'region', 'city'].forEach((k) => {
    const v = String(f[k] || '').trim();
    if (edit) b[k] = v || null; else if (v) b[k] = v;
  });
  if (!edit) b.code = f.code.trim();
  if (f.tierId) b.tierId = f.tierId; else if (edit) b.tierId = null;
  if (f.creditLimit !== '') b.creditLimit = Number(f.creditLimit); else if (edit) b.creditLimit = 0;
  ['latitude', 'longitude'].forEach((k) => {
    if (f[k] !== '') b[k] = Number(f[k]); else if (edit) b[k] = null;
  });
  if (edit) b.isActive = !!f.isActive;
  return b;
}

export default function Distributors() {
  const { has } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState('list');
  const [rows, setRows] = useState([]); const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const [page, setPage] = useState(1); const [search, setSearch] = useState(''); const [q, setQ] = useState('');
  const [tiers, setTiers] = useState([]);
  const [form, setForm] = useState(null);
  const [tf, setTf] = useState(null);
  const [lg, setLg] = useState(null);
  const [saving, setSaving] = useState(false);
  const canTiers = has('sales', 'VIEW');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const r = await api.get('/distributors', { params: { page, limit: 15, search: q || undefined } });
      setRows(r.data.data); setMeta(r.data.meta);
    } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
  }, [page, q]);
  const loadTiers = useCallback(() => {
    if (!canTiers) return;
    api.get('/sales/tiers').then((r) => setTiers(r.data.data || [])).catch(() => {});
  }, [canTiers]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadTiers(); }, [loadTiers]);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (form.id) await api.patch(`/distributors/${form.id}`, buildBody(form, true));
      else await api.post('/distributors', buildBody(form, false));
      toast.success('Distributor saved');
      setForm(null); load(); loadTiers();
    } catch (err) { toast.error(errMsg(err)); } finally { setSaving(false); }
  };

  const saveTier = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body = { name: tf.name.trim(), discountPct: Number(tf.discountPct || 0) };
      if (tf.id) await api.patch(`/sales/tiers/${tf.id}`, body); else await api.post('/sales/tiers', body);
      toast.success('Tier saved');
      setTf(null); loadTiers();
    } catch (err) { toast.error(errMsg(err)); } finally { setSaving(false); }
  };

  const saveLogin = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/users', {
        email: lg.email.trim(), fullName: lg.fullName.trim(), password: lg.password,
        type: 'DISTRIBUTOR', distributorId: lg.dist.id,
      });
      toast.success('Login created. Give the email and password to the distributor.');
      setLg(null); load();
    } catch (err) { toast.error(errMsg(err)); } finally { setSaving(false); }
  };

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="sales">
      <div className="page-head">
        <div><h1>Distributors</h1><p className="muted" style={{ margin: 0 }}>Accounts, price tiers, credit limits and portal logins.</p></div>
        {tab === 'list' && has('distributors', 'CREATE') && <button className="btn btn-primary" onClick={() => setForm({ ...EMPTY })}><FiPlus /> New distributor</button>}
        {tab === 'tiers' && has('sales', 'CREATE') && <button className="btn btn-primary" onClick={() => setTf({ name: '', discountPct: '0' })}><FiPlus /> New tier</button>}
      </div>

      <div className="so-tabs">
        <button className={`so-tab ${tab === 'list' ? 'active' : ''}`} onClick={() => setTab('list')}>Distributors</button>
        {canTiers && <button className={`so-tab ${tab === 'tiers' ? 'active' : ''}`} onClick={() => setTab('tiers')}>Price tiers</button>}
      </div>

      {tab === 'list' && (
        <div className="card">
          <form className="toolbar" onSubmit={(e) => { e.preventDefault(); setPage(1); setQ(search.trim()); }}>
            <input className="input" style={{ maxWidth: 280 }} placeholder="Search name, code, city or region" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search" />
            <button className="btn"><FiSearch /> Search</button>
          </form>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Distributor</th><th>Location</th><th>Tier</th><th>Credit limit</th><th>Owes</th><th>Orders</th><th>Logins</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {loading || error || !rows.length ? (
                  <TableState cols={9} loading={loading} error={error} onRetry={load} emptyText="No distributors yet. Create one, then add a price tier and a login." />
                ) : rows.map((d) => (
                  <tr key={d.id}>
                    <td><strong>{d.name}</strong><br /><span className="muted">{d.code}{d.phone ? ` · ${d.phone}` : ''}</span></td>
                    <td className="muted">{[d.city, d.region].filter(Boolean).join(', ') || '-'}</td>
                    <td>{d.tier || '-'}</td>
                    <td>{d.creditLimit > 0 ? etb(d.creditLimit) : <span className="muted">No limit</span>}</td>
                    <td>{etb(d.outstanding)}</td>
                    <td>{d.orders}</td>
                    <td>{d.logins}</td>
                    <td><span className={`badge ${d.isActive ? 'green' : 'red'}`}>{d.isActive ? 'Active' : 'Disabled'}</span></td>
                    <td>
                      <div className="row-actions">
                        {has('distributors', 'EDIT') && <button className="btn btn-sm" title="Edit" onClick={() => setForm({
                          id: d.id, code: d.code, name: d.name, tin: d.tin || '', contactName: d.contactName || '', phone: d.phone || '',
                          email: d.email || '', address: d.address || '', region: d.region || '', city: d.city || '', tierId: d.tierId || '',
                          creditLimit: d.creditLimit ? String(d.creditLimit) : '', latitude: d.latitude == null ? '' : String(d.latitude),
                          longitude: d.longitude == null ? '' : String(d.longitude), showOnMap: d.showOnMap, isActive: d.isActive,
                        })}><FiEdit2 /></button>}
                        {has('users', 'CREATE') && d.isActive && <button className="btn btn-sm" title="Create portal login" onClick={() => setLg({ dist: d, fullName: d.contactName || '', email: d.email || '', password: '' })}><FiKey /></button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination meta={meta} onPage={setPage} />
        </div>
      )}

      {tab === 'tiers' && (
        <div className="card">
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Tier</th><th>Discount off base price</th><th>Distributors</th><th>Price overrides</th><th /></tr></thead>
              <tbody>
                {!tiers.length ? <TableState cols={5} emptyText="No tiers yet. Create one, for example Gold with 10%." /> : tiers.map((t) => (
                  <tr key={t.id}>
                    <td><strong>{t.name}</strong></td><td>{t.discountPct}%</td><td>{t.distributors}</td><td>{t.items.length}</td>
                    <td>{has('sales', 'EDIT') && <button className="btn btn-sm" onClick={() => setTf({ id: t.id, name: t.name, discountPct: String(t.discountPct) })}><FiEdit2 /></button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {form && (
        <Modal title={form.id ? 'Edit distributor' : 'New distributor'} wide onClose={() => setForm(null)}
          footer={<><button className="btn" onClick={() => setForm(null)}>Cancel</button><button className="btn btn-primary" form="d-form" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button></>}>
          <form id="d-form" onSubmit={save}>
            <div className="grid-2">
              <div className="field"><label htmlFor="dc">Code</label><input id="dc" className="input" value={form.code} disabled={!!form.id} placeholder="e.g. D-001" onChange={set('code')} required /></div>
              <div className="field"><label htmlFor="dn">Company name</label><input id="dn" className="input" value={form.name} onChange={set('name')} required /></div>
            </div>
            <div className="grid-2">
              <div className="field"><label htmlFor="dco">Contact person</label><input id="dco" className="input" value={form.contactName} onChange={set('contactName')} /></div>
              <div className="field"><label htmlFor="dp">Phone</label><input id="dp" className="input" value={form.phone} onChange={set('phone')} placeholder="+251 9XX XXX XXX" /></div>
            </div>
            <div className="grid-2">
              <div className="field"><label htmlFor="de">Email</label><input id="de" className="input" type="email" value={form.email} onChange={set('email')} /></div>
              <div className="field"><label htmlFor="dt">TIN</label><input id="dt" className="input" value={form.tin} onChange={set('tin')} /></div>
            </div>
            <div className="field"><label htmlFor="da">Address</label><input id="da" className="input" value={form.address} onChange={set('address')} /></div>
            <div className="grid-2">
              <div className="field"><label htmlFor="dci">City</label><input id="dci" className="input" value={form.city} onChange={set('city')} /></div>
              <div className="field"><label htmlFor="dr">Region</label><input id="dr" className="input" value={form.region} onChange={set('region')} /></div>
            </div>
            <div className="grid-2">
              <div className="field"><label htmlFor="dti">Price tier</label>
                <select id="dti" className="input" value={form.tierId} onChange={set('tierId')}>
                  <option value="">No tier (base prices)</option>
                  {tiers.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.discountPct}%)</option>)}
                </select></div>
              <div className="field"><label htmlFor="dcl">Credit limit (ETB)</label><input id="dcl" className="input" type="number" min="0" step="any" value={form.creditLimit} onChange={set('creditLimit')} /><span className="hint">0 or empty means no limit.</span></div>
            </div>
            <div className="grid-2">
              <div className="field"><label htmlFor="dla">Latitude (public map)</label><input id="dla" className="input" type="number" step="any" value={form.latitude} onChange={set('latitude')} /></div>
              <div className="field"><label htmlFor="dlo">Longitude</label><input id="dlo" className="input" type="number" step="any" value={form.longitude} onChange={set('longitude')} /></div>
            </div>
            <label className="check"><input type="checkbox" checked={form.showOnMap} onChange={(e) => setForm({ ...form, showOnMap: e.target.checked })} /> Show on the public distributor map</label>
            {form.id && <label className="check"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Active (disabling also blocks their logins)</label>}
          </form>
        </Modal>
      )}

      {tf && (
        <Modal title={tf.id ? 'Edit price tier' : 'New price tier'} onClose={() => setTf(null)}
          footer={<><button className="btn" onClick={() => setTf(null)}>Cancel</button><button className="btn btn-primary" form="t-form" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button></>}>
          <form id="t-form" onSubmit={saveTier}>
            <div className="field"><label htmlFor="tn">Name</label><input id="tn" className="input" value={tf.name} onChange={(e) => setTf({ ...tf, name: e.target.value })} required /></div>
            <div className="field"><label htmlFor="td">Discount off base price (%)</label><input id="td" className="input" type="number" min="0" max="100" step="any" value={tf.discountPct} onChange={(e) => setTf({ ...tf, discountPct: e.target.value })} required /></div>
          </form>
        </Modal>
      )}

      {lg && (
        <Modal title={`Portal login: ${lg.dist.name}`} onClose={() => setLg(null)}
          footer={<><button className="btn" onClick={() => setLg(null)}>Cancel</button><button className="btn btn-primary" form="l-form" disabled={saving}>{saving ? 'Saving...' : 'Create login'}</button></>}>
          <form id="l-form" onSubmit={saveLogin}>
            <div className="field"><label htmlFor="lf">Full name</label><input id="lf" className="input" value={lg.fullName} onChange={(e) => setLg({ ...lg, fullName: e.target.value })} required /></div>
            <div className="field"><label htmlFor="le">Email (they log in with this)</label><input id="le" className="input" type="email" value={lg.email} onChange={(e) => setLg({ ...lg, email: e.target.value })} required /></div>
            <div className="field"><label htmlFor="lp">Password</label><input id="lp" className="input" type="password" autoComplete="new-password" value={lg.password} onChange={(e) => setLg({ ...lg, password: e.target.value })} required /><span className="hint">8+ characters with upper case, lower case and a number.</span></div>
          </form>
        </Modal>
      )}
    </div>
  );
}