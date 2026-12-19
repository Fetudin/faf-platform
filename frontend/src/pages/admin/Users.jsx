import { useCallback, useEffect, useState } from 'react';
import { FiPlus, FiSearch, FiEdit2, FiKey, FiTrash2, FiSlash, FiCheckCircle } from 'react-icons/fi';
import api, { errMsg } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/common/Toast';
import Modal from '../../components/common/Modal';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import Pagination from '../../components/common/Pagination';
import TableState from '../../components/common/TableState';
import PermissionGate from '../../components/common/PermissionGate';

const EMPTY = { email: '', fullName: '', phone: '', password: '', roleIds: [] };
const fmt = (d) => (d ? new Date(d).toLocaleString() : 'Never');

export default function Users() {
  const { has, user: me } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [active, setActive] = useState('');
  const [roles, setRoles] = useState([]);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [pw, setPw] = useState(null);
  const [confirm, setConfirm] = useState(null); // { kind: 'delete' | 'toggle', user }
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const r = await api.get('/users', { params: { page, limit: 15, search: q || undefined, isActive: active || undefined } });
      setRows(r.data.data);
      setMeta(r.data.meta);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, [page, q, active]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { api.get('/roles').then((r) => setRoles(r.data.data)).catch(() => {}); }, []);

  const assignable = roles.filter((r) => r.name !== 'Distributor' && (r.name !== 'Super Admin' || me.isSuperAdmin));
  const isSelf = form && form.id === me.id;
  const editingDistributor = form && form.type === 'DISTRIBUTOR';
  const showRoles = assignable.length > 0 && !isSelf && !editingDistributor;

  const toggleRole = (id) =>
    setForm((f) => ({ ...f, roleIds: f.roleIds.includes(id) ? f.roleIds.filter((x) => x !== id) : [...f.roleIds, id] }));

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (form.id) {
        await api.patch(`/users/${form.id}`, {
          fullName: form.fullName,
          phone: form.phone ? form.phone : null,
          ...(showRoles ? { roleIds: form.roleIds } : {}),
        });
        toast.success('User updated');
      } else {
        await api.post('/users', {
          email: form.email, fullName: form.fullName, password: form.password, type: 'STAFF',
          ...(form.phone ? { phone: form.phone } : {}), roleIds: form.roleIds,
        });
        toast.success('User created');
      }
      setForm(null);
      load();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post(`/users/${pw.user.id}/reset-password`, { newPassword: pw.value });
      toast.success('Password updated. The user must log in again.');
      setPw(null);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const runConfirm = async () => {
    setBusy(true);
    try {
      if (confirm.kind === 'delete') await api.delete(`/users/${confirm.user.id}`);
      else await api.post(`/users/${confirm.user.id}/toggle-active`);
      toast.success(confirm.kind === 'delete' ? 'User deleted' : 'User updated');
      setConfirm(null);
      load();
    } catch (err) {
      toast.error(errMsg(err));
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  };

  const submitSearch = (e) => { e.preventDefault(); setPage(1); setQ(search.trim()); };

  return (
    <>
      <div className="page-head">
        <div><h1>Users</h1><p className="muted" style={{ margin: 0 }}>Create accounts, assign roles, disable access.</p></div>
        <PermissionGate perm="users:CREATE">
          <button className="btn btn-primary" onClick={() => setForm({ ...EMPTY })}><FiPlus /> New user</button>
        </PermissionGate>
      </div>

      <div className="card">
        <form className="toolbar" onSubmit={submitSearch}>
          <input className="input" style={{ maxWidth: 280 }} placeholder="Search name, email or phone" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search users" />
          <select className="input" style={{ maxWidth: 160 }} value={active} onChange={(e) => { setPage(1); setActive(e.target.value); }} aria-label="Status filter">
            <option value="">All statuses</option>
            <option value="true">Active</option>
            <option value="false">Disabled</option>
          </select>
          <button className="btn"><FiSearch /> Search</button>
        </form>

        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>User</th><th>Roles</th><th>Status</th><th>Last login</th><th>Actions</th></tr></thead>
            <tbody>
              {loading || error || !rows.length ? (
                <TableState cols={5} loading={loading} error={error} onRetry={load} emptyText="No users found." />
              ) : rows.map((u) => (
                <tr key={u.id}>
                  <td><strong>{u.fullName}</strong><br /><span className="muted">{u.email}</span></td>
                  <td>{u.roles.map((r) => <span key={r.id} className="badge blue">{r.name}</span>)}{u.type === 'DISTRIBUTOR' && <span className="badge">Distributor user</span>}</td>
                  <td><span className={`badge ${u.isActive ? 'green' : 'red'}`}>{u.isActive ? 'Active' : 'Disabled'}</span>{u.twoFactorEnabled && <span className="badge">2FA</span>}</td>
                  <td className="muted">{fmt(u.lastLoginAt)}</td>
                  <td>
                    <div className="row-actions">
                      {has('users', 'EDIT') && <button className="btn btn-sm" title="Edit" onClick={() => setForm({ id: u.id, type: u.type, email: u.email, fullName: u.fullName, phone: u.phone || '', password: '', roleIds: u.roles.map((r) => r.id) })}><FiEdit2 /></button>}
                      {has('users', 'EDIT') && <button className="btn btn-sm" title="Reset password" onClick={() => setPw({ user: u, value: '' })}><FiKey /></button>}
                      {has('users', 'EDIT') && u.id !== me.id && <button className="btn btn-sm" title={u.isActive ? 'Disable' : 'Enable'} onClick={() => setConfirm({ kind: 'toggle', user: u })}>{u.isActive ? <FiSlash /> : <FiCheckCircle />}</button>}
                      {has('users', 'DELETE') && u.id !== me.id && <button className="btn btn-sm btn-danger" title="Delete" onClick={() => setConfirm({ kind: 'delete', user: u })}><FiTrash2 /></button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination meta={meta} onPage={setPage} />
      </div>

      {form && (
        <Modal title={form.id ? 'Edit user' : 'New user'} onClose={() => setForm(null)}
          footer={<><button className="btn" onClick={() => setForm(null)}>Cancel</button><button className="btn btn-primary" form="user-form" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button></>}>
          <form id="user-form" onSubmit={save}>
            <div className="field"><label htmlFor="fn">Full name</label><input id="fn" className="input" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required /></div>
            <div className="grid-2">
              <div className="field"><label htmlFor="em">Email</label><input id="em" className="input" type="email" value={form.email} disabled={!!form.id} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></div>
              <div className="field"><label htmlFor="ph">Phone</label><input id="ph" className="input" placeholder="+251 9XX XXX XXX" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            </div>
            {!form.id && (
              <div className="field"><label htmlFor="pwd">Password</label><input id="pwd" className="input" type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /><span className="hint">8+ characters, upper case, lower case and a number.</span></div>
            )}
            {showRoles && (
              <div className="field"><label>Roles</label>
                {assignable.map((r) => (
                  <label key={r.id} className="check"><input type="checkbox" checked={form.roleIds.includes(r.id)} onChange={() => toggleRole(r.id)} /> {r.name}</label>
                ))}
              </div>
            )}
            {isSelf && <p className="hint">You cannot change your own roles.</p>}
          </form>
        </Modal>
      )}

      {pw && (
        <Modal title={`Reset password: ${pw.user.fullName}`} onClose={() => setPw(null)}
          footer={<><button className="btn" onClick={() => setPw(null)}>Cancel</button><button className="btn btn-primary" form="pw-form" disabled={saving}>{saving ? 'Saving...' : 'Set password'}</button></>}>
          <form id="pw-form" onSubmit={savePassword}>
            <div className="field"><label htmlFor="np">New password</label><input id="np" className="input" type="password" autoComplete="new-password" value={pw.value} onChange={(e) => setPw({ ...pw, value: e.target.value })} required /></div>
            <p className="hint">The user will be logged out everywhere and must sign in with this password.</p>
          </form>
        </Modal>
      )}

      {confirm && (
        <ConfirmDialog
          danger={confirm.kind === 'delete' || confirm.user.isActive}
          title={confirm.kind === 'delete' ? 'Delete user' : confirm.user.isActive ? 'Disable user' : 'Enable user'}
          message={confirm.kind === 'delete' ? `Delete ${confirm.user.fullName}? They will no longer be able to log in.` : `${confirm.user.isActive ? 'Disable' : 'Enable'} ${confirm.user.fullName}?`}
          confirmText={confirm.kind === 'delete' ? 'Delete' : confirm.user.isActive ? 'Disable' : 'Enable'}
          busy={busy} onConfirm={runConfirm} onCancel={() => setConfirm(null)}
        />
      )}
    </>
  );
}