// PDF export with no extra library: builds a clean A4 page and opens the browser's "Save as PDF".
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const table = ({ title, columns, rows }) => `${title ? `<h2>${esc(title)}</h2>` : ''}<table><thead><tr>${columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${
  rows.length ? rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${columns.length}">No records.</td></tr>`}</tbody></table>`;

export const reportHtml = ({ title, subtitle = '', by = '', tables }) => `<!doctype html><html><head><meta charset="utf-8"><title>${esc(`FAF ${title} ${subtitle}`.trim())}</title><style>
@page { size: A4; margin: 14mm; }
body { font: 11px/1.45 system-ui, 'Noto Sans Ethiopic', Nyala, sans-serif; color: #111; margin: 0; }
header { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid #0e2542; padding-bottom: 10px; }
header img { width: 90px; } h1 { font-size: 18px; margin: 0; } h2 { font-size: 13px; margin: 18px 0 6px; }
p { margin: 2px 0; color: #444; }
table { width: 100%; border-collapse: collapse; margin-top: 8px; }
th, td { border: 1px solid #bbb; padding: 4px 6px; text-align: left; vertical-align: top; }
th { background: #eef2f6; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
thead { display: table-header-group; } tr { break-inside: avoid; }
</style></head><body><header><img src="${window.location.origin}/logo.png" alt=""><div><h1>${esc(title)}</h1><p>FAF Sanitary Manufacturing PLC</p></div></header>
<p>${esc(subtitle)}</p><p>Created ${esc(new Date().toLocaleString('en-GB'))}${by ? ` by ${esc(by)}` : ''}</p>${tables.map(table).join('')}</body></html>`;

export function downloadPdf(report) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;';
  frame.onload = () => {
    const w = frame.contentWindow;
    w.onafterprint = () => frame.remove();
    w.focus();
    w.print();
  };
  frame.srcdoc = reportHtml(report);
  document.body.appendChild(frame);
}

// Every page of a list endpoint. `stop` ends early once older rows are reached.
export async function fetchAll(api, url, stop) {
  const out = [];
  for (let page = 1; page <= 200; page += 1) {
    const { data } = await api.get(url, { params: { page, limit: 100 } });
    const rows = data.data || [];
    out.push(...rows);
    const total = data.meta && (data.meta.totalPages || data.meta.pages || (data.meta.total && Math.ceil(data.meta.total / 100)));
    if (!rows.length || rows.length < 100 || (total && page >= total) || (stop && stop(rows))) break;
  }
  return out;
}

// Plain text of a table cell that was written for the screen.
export const textOf = (node) => {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (typeof node !== 'object') return String(node);
  if (typeof node.type === 'function') return textOf(node.type(node.props));
  return textOf(node.props && node.props.children);
};
