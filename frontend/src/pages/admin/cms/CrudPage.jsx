import { useCallback, useEffect, useState } from 'react';
import { FiPlus, FiEdit2, FiTrash2, FiSearch } from 'react-icons/fi';
import api, { errMsg } from '../../../services/api';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../components/common/Toast';
import Modal from '../../../components/common/Modal';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import Pagination from '../../../components/common/Pagination';
import TableState from '../../../components/common/TableState';
import { ImageField, ImagesField, LinksField, SpecsField } from '../../../components/common/UploadFields';

const slugify = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

function initialValues(config, item) {
  const f = {};
  for (const fd of config.fields) {
    const raw = item ? item[fd.name] : undefined;
    switch (fd.type) {
      case 'loc': f[fd.name] = { en: (raw && raw.en) || '', am: (raw && raw.am) || '' }; break;
      case 'checkbox': f[fd.name] = raw !== undefined ? !!raw : !!fd.default; break;
      case 'number': f[fd.name] = raw !== undefined && raw !== null ? raw : fd.default || 0; break;
      case 'images': case 'specs': case 'links': f[fd.name] = raw || []; break;
      case 'date': f[fd.name] = raw ? String(raw).slice(0, 10) : ''; break;
      default: f[fd.name] = raw !== undefined && raw !== null ? raw : fd.default || '';
    }
  }
  return f;
}

function toPayload(config, values) {
  const p = {};
  for (const fd of config.fields) {
    const v = values[fd.name];
    if (fd.type === 'loc') p[fd.name] = { en: v.en.trim(), am: v.am.trim() };
    else if (fd.type === 'number') p[fd.name] = Number(v || 0);
    else if (fd.type === 'checkbox' || fd.type === 'images' || fd.type === 'specs' || fd.type === 'links') p[fd.name] = v;
    else p[fd.name] = typeof v === 'string' ? v.trim() : v;
  }
  return p;
}

function missingField(config, values) {
  for (const fd of config.fields) {
    if (!fd.required) continue;
    const v = values[fd.name];
    if (fd.type === 'loc' ? !v.en.trim() : !String(v || '').trim()) return fd.label;
  }
  return null;
}

export default function CrudPage({ config }) {
  const { has } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [form, setForm] = useState(null); // { id?, values }
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState(null);
  const [opts, setOpts] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const r = await api.get(config.endpoint, { params: { page, limit: 20, search: q || undefined } });
      setRows(r.data.data);
      setMeta(r.data.meta);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, [config, page, q]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    config.fields.filter((f) => f.optionsUrl).forEach((f) => {
      api.get(f.optionsUrl, { params: { limit: 100 } })
        .then((r) => setOpts((o) => ({ ...o, [f.name]: r.data.data.map(f.optionMap) })))
        .catch(() => {});
    });
  }, [config]);

  const openForm = (item) => { setSlugTouched(!!item); setForm({ id: item && item.id, values: initialValues(config, item) }); };

  const setVal = (name, value) =>
    setForm((f) => {
      const values = { ...f.values, [name]: value };
      for (const fd of config.fields) {
        if (fd.type === 'slug' && fd.from === name && !f.id && !slugTouched) values[fd.name] = slugify(typeof value === 'object' ? value.en : value);
      }
      return { ...f, values };
    });

  const save = async (e) => {
    e.preventDefault();
    const missing = missingField(config, form.values);
    if (missing) return toast.error(`${missing} is required`);
    setSaving(true);
    try {
      const payload = toPayload(config, form.values);
      if (form.id) await api.patch(`${config.endpoint}/${form.id}`, payload);
      else await api.post(config.endpoint, payload);
      toast.success('Saved');
      setForm(null);
      load();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setSaving(true);
    try {
      await api.delete(`${config.endpoint}/${del.id}`);
      toast.success('Deleted');
      setDel(null);
      load();
    } catch (err) {
      toast.error(errMsg(err));
      setDel(null);
    } finally {
      setSaving(false);
    }
  };

  const renderField = (fd) => {
    const v = form.values[fd.name];
    const id = `f-${fd.name}`;
    let control;
    switch (fd.type) {
      case 'loc':
        control = (
          <div className="grid-2">
            {['en', 'am'].map((l) => {
              const props = { className: 'input', placeholder: l === 'en' ? 'English' : 'አማርኛ', value: v[l], onChange: (e) => setVal(fd.name, { ...v, [l]: e.target.value }) };
              return fd.multiline ? <textarea key={l} rows={fd.rows || 5} {...props} /> : <input key={l} {...props} />;
            })}
          </div>
        );
        break;
      case 'checkbox':
        control = <label className="check"><input id={id} type="checkbox" checked={!!v} onChange={(e) => setVal(fd.name, e.target.checked)} /> {fd.checkLabel || 'Yes'}</label>;
        break;
      case 'select':
        control = (
          <select id={id} className="input" value={v} onChange={(e) => setVal(fd.name, e.target.value)}>
            {!fd.options && <option value="">Select...</option>}
            {(fd.options || opts[fd.name] || []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        );
        break;
      case 'image': control = <ImageField value={v} onChange={(x) => setVal(fd.name, x)} />; break;
      case 'images': control = <ImagesField value={v} onChange={(x) => setVal(fd.name, x)} />; break;
      case 'links': control = <LinksField value={v} onChange={(x) => setVal(fd.name, x)} />; break;
      case 'specs': control = <SpecsField value={v} onChange={(x) => setVal(fd.name, x)} />; break;
      case 'slug':
        control = <input id={id} className="input" value={v} onChange={(e) => { setSlugTouched(true); setVal(fd.name, e.target.value); }} />;
        break;
      default:
        control = <input id={id} className="input" type={fd.type === 'number' ? 'number' : fd.type === 'date' ? 'date' : 'text'} step={fd.type === 'number' ? 'any' : undefined} value={v} onChange={(e) => setVal(fd.name, e.target.value)} />;
    }
    return (
      <div key={fd.name} className={`field ${fd.half ? '' : 'full'}`}>
        <label htmlFor={id}>{fd.label}{fd.required ? ' *' : ''}</label>
        {control}
        {fd.hint && <span className="hint">{fd.hint}</span>}
      </div>
    );
  };

  return (
    <>
      <div className="page-head">
        <div><h1>{config.title}</h1><p className="muted" style={{ margin: 0 }}>{config.subtitle}</p></div>
        {has('cms', 'CREATE') && <button className="btn btn-primary" onClick={() => openForm(null)}><FiPlus /> New</button>}
      </div>

      <div className="card">
        {config.searchable && (
          <form className="toolbar" onSubmit={(e) => { e.preventDefault(); setPage(1); setQ(search.trim()); }}>
            <input className="input" style={{ maxWidth: 280 }} placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search" />
            <button className="btn"><FiSearch /> Search</button>
          </form>
        )}
        <div className="table-wrap">
          <table className="table">
            <thead><tr>{config.columns.map((c) => <th key={c.label}>{c.label}</th>)}<th>Actions</th></tr></thead>
            <tbody>
              {loading || error || !rows.length ? (
                <TableState cols={config.columns.length + 1} loading={loading} error={error} onRetry={load} emptyText="Nothing here yet. Click New to add the first item." />
              ) : rows.map((r) => (
                <tr key={r.id}>
                  {config.columns.map((c) => <td key={c.label}>{c.render ? c.render(r) : r[c.key]}</td>)}
                  <td>
                    <div className="row-actions">
                      {has('cms', 'EDIT') && <button className="btn btn-sm" title="Edit" onClick={() => openForm(r)}><FiEdit2 /></button>}
                      {has('cms', 'DELETE') && <button className="btn btn-sm btn-danger" title="Delete" onClick={() => setDel(r)}><FiTrash2 /></button>}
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
        <Modal title={`${form.id ? 'Edit' : 'New'}: ${config.title}`} wide onClose={() => setForm(null)}
          footer={<><button className="btn" onClick={() => setForm(null)}>Cancel</button><button className="btn btn-primary" form="crud-form" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button></>}>
          <form id="crud-form" onSubmit={save} className="form-grid">{config.fields.map(renderField)}</form>
        </Modal>
      )}
      {del && <ConfirmDialog danger title="Delete" message="Delete this item? This cannot be undone." confirmText="Delete" busy={saving} onConfirm={remove} onCancel={() => setDel(null)} />}
    </>
  );
}