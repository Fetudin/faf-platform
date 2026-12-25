import { useEffect, useState } from 'react';
import { FiDownload } from 'react-icons/fi';
import api, { errMsg } from '../../services/api';
import { etb, fd } from '../../components/portal/ui';
import '../../styles/dashboard-theme.css';
import '../../styles/portal.css';

const safe = (s) => (/^[=+\-@]/.test(String(s)) ? "'" + s : String(s));
const esc = (v) => '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"';

export default function PortalAccountStatement() {
  const [from, setFrom] = useState('');
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let off = false;
    setLoading(true); setErr('');
    api.get('/portal/statement', { params: { from: from || undefined } })
      .then((r) => { if (!off) setD(r.data.data); })
      .catch((e) => { if (!off) setErr(errMsg(e)); })
      .finally(() => { if (!off) setLoading(false); });
    return () => { off = true; };
  }, [from]);

  const csv = () => {
    const lines = [['Date', 'Description', 'Debit', 'Credit', 'Balance'].map(esc).join(',')];
    d.rows.forEach((r) => lines.push([esc(fd(r.date)), esc(safe(r.text)), esc(r.debit || ''), esc(r.credit || ''), esc(r.balance)].join(',')));
    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'account-statement.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="px">
      <div className="px-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
        <div><h1 className="fx-title">Account <span className="fx-glow">statement</span></h1><div className="fx-sub">Invoices and payments in date order. A positive balance is what you owe.</div></div>
        <button className="btn" disabled={!d || !d.rows.length} onClick={csv}><FiDownload /> Download CSV</button>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="toolbar">
          <label className="muted" htmlFor="sf">From</label>
          <input id="sf" className="input" type="date" style={{ maxWidth: 180 }} value={from} onChange={(e) => setFrom(e.target.value)} />
          {from && <button className="btn btn-sm" onClick={() => setFrom('')}>Show everything</button>}
        </div>
        {err && <p>{err}</p>}
        {loading && !d && <p className="muted">Loading...</p>}
        {d && (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Date</th><th>Description</th><th>Debit</th><th>Credit</th><th>Balance</th></tr></thead>
              <tbody>
                {from && <tr><td className="muted">-</td><td><em>Balance brought forward</em></td><td /><td /><td>{etb(d.opening)}</td></tr>}
                {!d.rows.length && <tr><td colSpan={5} className="state-cell">No activity {from ? 'in this period' : 'yet'}.</td></tr>}
                {d.rows.map((r, i) => (
                  <tr key={i}>
                    <td>{fd(r.date)}</td><td>{r.text}</td>
                    <td>{r.debit ? etb(r.debit) : '-'}</td><td>{r.credit ? etb(r.credit) : '-'}</td><td>{etb(r.balance)}</td>
                  </tr>
                ))}
                <tr><td /><td><strong>Current balance</strong></td><td /><td /><td><strong>{etb(d.closing)}</strong></td></tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}