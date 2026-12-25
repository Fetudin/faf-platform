import { useEffect, useState } from 'react';
import api, { errMsg } from '../../services/api';
import Modal from '../../components/common/Modal';
import { useToast } from '../../components/common/Toast';

const label = (x) => (x.sku ? `${x.sku} - ${(x.name && (x.name.en || x.name.am)) || ''}` : (typeof x.name === 'string' ? x.name : x.number || x.code || x.id));

// field: { name, label, type: text|number|date|select|lines|hidden, options, lookup, default, fixed, cols }
// col:   { name, label, type: text|number|select|ro|hidden, options, lookup, default }
function Cell({ c, val, onChange, opts }) {
  if (c.type === 'ro') return <span>{val}</span>;
  if (c.type === 'select') {
    const list = c.options || opts[c.lookup] || [];
    return (
      <select className="input" value={val} onChange={(e) => onChange(e.target.value)}>
        <option value="">Select...</option>
        {list.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    );
  }
  return <input className="input" type={c.type === 'number' ? 'number' : 'text'} step="any" min={c.type === 'number' ? 0 : undefined} value={val} onChange={(e) => onChange(e.target.value)} />;
}

export default function FormModal({ title, fields, initial, submitText = 'Save', onSubmit, onClose }) {
  const toast = useToast();
  const [opts, setOpts] = useState({});
  const [busy, setBusy] = useState(false);
  const [v, setV] = useState(() => {
    const o = {};
    fields.forEach((f) => { o[f.name] = initial && initial[f.name] !== undefined ? initial[f.name] : f.type === 'lines' ? [] : (f.default !== undefined ? f.default : ''); });
    return o;
  });

  useEffect(() => {
    const keys = new Set();
    fields.forEach((f) => { if (f.lookup) keys.add(f.lookup); (f.cols || []).forEach((c) => c.lookup && keys.add(c.lookup)); });
    keys.forEach((k) => api.get(`/lookup/${k}`).then((r) => setOpts((o) => ({ ...o, [k]: r.data.data.map((x) => ({ value: x.id, label: label(x) })) }))).catch(() => {}));
    // eslint-disable-next-line
  }, []);

  const clean = () => {
    const out = {};
    fields.forEach((f) => {
      const x = v[f.name];
      if (f.type === 'lines') {
        out[f.name] = x.map((r) => {
          const o = {};
          f.cols.forEach((c) => {
            const y = r[c.name];
            if (c.type === 'ro' || y === '' || y === undefined) return;
            o[c.name] = c.type === 'number' ? Number(y) : y;
          });
          return o;
        });
      } else if (x !== '' && x !== undefined) out[f.name] = f.type === 'number' ? Number(x) : x;
    });
    return out;
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await onSubmit(clean()); onClose(); } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };

  const setLine = (fn, i, k, val) => setV((s) => ({ ...s, [fn]: s[fn].map((r, n) => (n === i ? { ...r, [k]: val } : r)) }));

  return (
    <Modal title={title} wide onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" form="erp-form" disabled={busy}>{busy ? 'Saving...' : submitText}</button></>}>
      <form id="erp-form" onSubmit={submit}>
        {fields.filter((f) => f.type !== 'hidden').map((f) => (
          <div className="field" key={f.name}>
            <label>{f.label}</label>
            {f.type === 'lines' ? (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr>{f.cols.filter((c) => c.type !== 'hidden').map((c) => <th key={c.name}>{c.label}</th>)}{!f.fixed && <th />}</tr></thead>
                  <tbody>
                    {v[f.name].map((r, i) => (
                      <tr key={i}>
                        {f.cols.filter((c) => c.type !== 'hidden').map((c) => (
                          <td key={c.name}><Cell c={c} val={r[c.name] === undefined ? '' : r[c.name]} opts={opts} onChange={(val) => setLine(f.name, i, c.name, val)} /></td>
                        ))}
                        {!f.fixed && <td><button type="button" className="btn btn-sm" onClick={() => setV((s) => ({ ...s, [f.name]: s[f.name].filter((_, n) => n !== i) }))}>Remove</button></td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!f.fixed && <button type="button" className="btn btn-sm" onClick={() => setV((s) => ({ ...s, [f.name]: [...s[f.name], Object.fromEntries(f.cols.map((c) => [c.name, c.default !== undefined ? c.default : '']))] }))}>+ Add line</button>}
              </div>
            ) : f.type === 'select' ? (
              <select className="input" value={v[f.name]} onChange={(e) => setV({ ...v, [f.name]: e.target.value })}>
                <option value="">Select...</option>
                {(f.options || opts[f.lookup] || []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : (
              <input className="input" type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'password' ? 'password' : 'text'} step="any" value={v[f.name]} onChange={(e) => setV({ ...v, [f.name]: e.target.value })} />
            )}
          </div>
        ))}
      </form>
    </Modal>
  );
}