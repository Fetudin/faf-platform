import { useRef, useState } from 'react';
import { FiUpload, FiTrash2, FiPlus, FiX } from 'react-icons/fi';
import { uploadFile } from '../../services/upload';
import { errMsg } from '../../services/api';
import { useToast } from './Toast';

function useUploader(kind) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (file) => {
    setBusy(true);
    try { return await uploadFile(file, kind); }
    catch (e) { toast.error(errMsg(e)); return null; }
    finally { setBusy(false); }
  };
  return { busy, run };
}

export function ImageField({ value, onChange }) {
  const ref = useRef(null);
  const { busy, run } = useUploader('image');
  const pick = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const url = await run(file);
    if (url) onChange(url);
  };
  return (
    <div className="upload-box">
      {value ? <img src={value} alt="" className="upload-thumb" /> : <div className="upload-thumb">No image</div>}
      <div className="row-actions">
        <input ref={ref} type="file" accept="image/*" hidden onChange={pick} />
        <button type="button" className="btn btn-sm" disabled={busy} onClick={() => ref.current.click()}><FiUpload /> {busy ? 'Uploading...' : value ? 'Replace' : 'Upload'}</button>
        {value && <button type="button" className="btn btn-sm" onClick={() => onChange('')}><FiTrash2 /> Remove</button>}
      </div>
    </div>
  );
}

export function ImagesField({ value, onChange }) {
  const ref = useRef(null);
  const { busy, run } = useUploader('image');
  const pick = async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    const added = [];
    for (const f of files) { const url = await run(f); if (url) added.push(url); }
    if (added.length) onChange([...value, ...added]);
  };
  return (
    <div className="thumb-grid">
      {value.map((u, i) => (
        <div className="thumb" key={u + i}>
          <img src={u} alt="" className="upload-thumb" />
          <button type="button" className="btn btn-sm btn-icon" aria-label="Remove image" onClick={() => onChange(value.filter((_, k) => k !== i))}><FiX /></button>
        </div>
      ))}
      <input ref={ref} type="file" accept="image/*" multiple hidden onChange={pick} />
      <button type="button" className="btn btn-sm" disabled={busy} onClick={() => ref.current.click()}><FiPlus /> {busy ? 'Uploading...' : 'Add images'}</button>
    </div>
  );
}

export function LinksField({ value, onChange }) {
  const ref = useRef(null);
  const { busy, run } = useUploader('document');
  const pick = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const url = await run(file);
    if (url) onChange([...value, { label: file.name.replace(/\.[^.]+$/, ''), url }]);
  };
  const edit = (i, label) => onChange(value.map((x, k) => (k === i ? { ...x, label } : x)));
  return (
    <div>
      {value.map((d, i) => (
        <div className="kv-row" key={d.url + i} style={{ gridTemplateColumns: '1fr auto' }}>
          <input className="input" value={d.label} onChange={(e) => edit(i, e.target.value)} aria-label="File label" />
          <button type="button" className="btn btn-sm" onClick={() => onChange(value.filter((_, k) => k !== i))}><FiTrash2 /></button>
        </div>
      ))}
      <input ref={ref} type="file" accept=".pdf,.doc,.docx" hidden onChange={pick} />
      <button type="button" className="btn btn-sm" disabled={busy} onClick={() => ref.current.click()}><FiUpload /> {busy ? 'Uploading...' : 'Upload PDF / Word file'}</button>
    </div>
  );
}

export function SpecsField({ value, onChange }) {
  const edit = (i, k, v) => onChange(value.map((x, n) => (n === i ? { ...x, [k]: v } : x)));
  return (
    <div>
      {value.map((s, i) => (
        <div className="kv-row" key={i}>
          <input className="input" placeholder="Name (e.g. Material)" value={s.label} onChange={(e) => edit(i, 'label', e.target.value)} />
          <input className="input" placeholder="Value" value={s.value} onChange={(e) => edit(i, 'value', e.target.value)} />
          <button type="button" className="btn btn-sm" aria-label="Remove row" onClick={() => onChange(value.filter((_, k) => k !== i))}><FiTrash2 /></button>
        </div>
      ))}
      <button type="button" className="btn btn-sm" onClick={() => onChange([...value, { label: '', value: '' }])}><FiPlus /> Add row</button>
    </div>
  );
}