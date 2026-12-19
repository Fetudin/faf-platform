import { useCallback, useEffect, useMemo, useState } from 'react';
import { FiPlus, FiSave, FiTrash2 } from 'react-icons/fi';
import api, { errMsg } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/common/Toast';
import Modal from '../../components/common/Modal';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import PermissionGate from '../../components/common/PermissionGate';

export default function Roles() {
  const { has, user: me } = useAuth();
  const toast = useToast();
  const [roles, setRoles] = useState([]);
  const [catalog, setCatalog] = useState(null);
  const [sel, setSel] = useState(null);
  const [detail, setDetail] = useState(null);
  const [perms, setPerms] = useState(new Set());
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [newRole, setNewRole] = useState(null);
  const [del, setDel] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadRoles = useCallback(async (select) => {
    try {
      const r = await api.get('/roles');
      setRoles(r.data.data);
      setSel((prev) => select || prev || (r.data.data[0] && r.data.data[0].id) || null);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadRoles(); }, [loadRoles]);
  useEffect(() => { api.get('/permissions').then((r) => setCatalog(r.data.data)).catch((e) => setError(errMsg(e))); }, []);

  useEffect(() => {
    if (!sel) return;
    setDetail(null);
    api.get(`/roles/${sel}`).then((r) => {
      setDetail(r.data.data);
      setPerms(new Set(r.data.data.permissions.map((p) => `${p.module}:${p.action}`)));
      setDirty(false);
    }).catch((e) => toast.error(errMsg(e)));
  }, [sel, toast]);

  const groups = useMemo(() => {
    const g = {};
    if (catalog) catalog.modules.forEach((m) => { (g[m.group] = g[m.group] || []).push(m); });
    return g;
  }, [catalog]);

  const readOnly = !detail || detail.name === 'Super Admin' || !has('roles', 'EDIT');
  const cellDisabled = (m, a) => readOnly || (!me.isSuperAdmin && !has(m, a));

  const flip = (key) => {
    setPerms((prev) => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });
    setDirty(true);
  };
  const flipRow = (m) => {
    const keys = catalog.actions.filter((a) => !cellDisabled(m, a)).map((a) => `${m}:${a}`);
    const allOn = keys.every((k) => perms.has(k));
    setPerms((prev) => { const n = new Set(prev); keys.forEach((k) => (allOn ? n.delete(k) : n.add(k))); return n; });
    setDirty(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      const permissions = [...perms].map((k) => { const [module, action] = k.split(':'); return { module, action }; });
      await api.put(`/roles/${detail.id}/permissions`, { permissions });
      toast.success('Permissions saved. They apply immediately.');
      setDirty(false);
      loadRoles();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setSaving(false);
    }
  };

  const create = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await api.post('/roles', { name: newRole.name, description: newRole.description || undefined, permissions: [] });
      toast.success('Role created. Now tick its permissions.');
      setNewRole(null);
      await loadRoles(r.data.data.id);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setSaving(true);
    try {
      await api.delete(`/roles/${detail.id}`);
      toast.success('Role deleted');
      setDel(false);
      setSel(null);
      setDetail(null);
      await loadRoles();
    } catch (err) {
      toast.error(errMsg(err));
      setDel(false);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="card muted">Loading...</div>;
  if (error) return <div className="card"><div className="form-error">{error}</div></div>;

  return (
    <>
      <div className="page-head">
        <div><h1>Roles & Permissions</h1><p className="muted" style={{ margin: 0 }}>Tick what each role can do per module. Changes apply immediately, no code change needed.</p></div>
        <PermissionGate perm="roles:CREATE">
          <button className="btn btn-primary" onClick={() => setNewRole({ name: '', description: '' })}><FiPlus /> New role</button>
        </PermissionGate>
      </div>

      <div className="roles-layout">
        <div className="card" style={{ padding: 'var(--sp-2)' }}>
          {roles.map((r) => (
            <button key={r.id} className={`role-item ${sel === r.id ? 'active' : ''}`} onClick={() => setSel(r.id)}>
              <strong>{r.name}</strong><br />
              <span className="muted">{r.userCount} user(s) · {r.permissionCount} permissions</span>
            </button>
          ))}
        </div>

        <div className="card">
          {!detail || !catalog ? <span className="muted">Loading...</span> : (
            <>
              <div className="page-head" style={{ marginBottom: 'var(--sp-3)' }}>
                <div>
                  <h2 style={{ marginBottom: 0 }}>{detail.name} {detail.isSystem && <span className="badge">System</span>}</h2>
                  <span className="muted">{detail.description || 'No description'}</span>
                  {detail.name === 'Super Admin' && <p className="hint">The Super Admin role always has full access and cannot be edited.</p>}
                </div>
                <div className="row-actions">
                  {has('roles', 'DELETE') && !detail.isSystem && <button className="btn btn-danger" onClick={() => setDel(true)}><FiTrash2 /> Delete</button>}
                  {!readOnly && <button className="btn btn-primary" onClick={save} disabled={!dirty || saving}><FiSave /> {saving ? 'Saving...' : 'Save permissions'}</button>}
                </div>
              </div>

              <div className="table-wrap">
                <table className="table matrix">
                  <thead>
                    <tr><th>Module</th>{catalog.actions.map((a) => <th key={a}>{a}</th>)}<th>All</th></tr>
                  </thead>
                  <tbody>
                    {Object.entries(groups).map(([group, mods]) => (
                      <>
                        <tr key={`g-${group}`} className="group-row"><td colSpan={catalog.actions.length + 2}>{group}</td></tr>
                        {mods.map((m) => (
                          <tr key={m.key}>
                            <td>{m.label}</td>
                            {catalog.actions.map((a) => (
                              <td key={a}>
                                <input type="checkbox" aria-label={`${m.label} ${a}`} checked={perms.has(`${m.key}:${a}`)} disabled={cellDisabled(m.key, a)} onChange={() => flip(`${m.key}:${a}`)} />
                              </td>
                            ))}
                            <td><button className="btn btn-sm" disabled={readOnly} onClick={() => flipRow(m.key)}>Toggle</button></td>
                          </tr>
                        ))}
                      </>
                    ))}
                  </tbody>
                </table>
              </div>
              {!me.isSuperAdmin && <p className="hint">Greyed boxes are permissions you do not hold yourself, so you cannot grant them.</p>}
            </>
          )}
        </div>
      </div>

      {newRole && (
        <Modal title="New role" onClose={() => setNewRole(null)}
          footer={<><button className="btn" onClick={() => setNewRole(null)}>Cancel</button><button className="btn btn-primary" form="role-form" disabled={saving}>{saving ? 'Saving...' : 'Create'}</button></>}>
          <form id="role-form" onSubmit={create}>
            <div className="field"><label htmlFor="rn">Role name</label><input id="rn" className="input" value={newRole.name} onChange={(e) => setNewRole({ ...newRole, name: e.target.value })} required autoFocus /></div>
            <div className="field"><label htmlFor="rd">Description</label><input id="rd" className="input" value={newRole.description} onChange={(e) => setNewRole({ ...newRole, description: e.target.value })} /></div>
          </form>
        </Modal>
      )}

      {del && <ConfirmDialog danger title="Delete role" message={`Delete the role "${detail.name}"? This only works if no user has it.`} confirmText="Delete" busy={saving} onConfirm={remove} onCancel={() => setDel(false)} />}
    </>
  );
}