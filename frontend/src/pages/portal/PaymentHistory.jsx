import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../../services/api';
import Pagination from '../../components/common/Pagination';
import TableState from '../../components/common/TableState';
import { etb, fd, pretty } from '../../components/portal/ui';
import '../../styles/dashboard-theme.css';
import '../../styles/portal.css';

export default function PortalPaymentHistory() {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const r = await api.get('/portal/payments', { params: { page, limit: 15 } });
      setRows(r.data.data); setMeta(r.data.meta);
    } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
  }, [page]);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="px">
      <div className="px-head"><h1 className="fx-title">Payment <span className="fx-glow">history</span></h1><div className="fx-sub">Every payment FAF has received from you.</div></div>
      <div className="card" style={{ marginTop: 16 }}>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Date</th><th>Invoice</th><th>Amount</th><th>Method</th><th>Reference</th></tr></thead>
            <tbody>
              {loading || error || !rows.length ? (
                <TableState cols={5} loading={loading} error={error} onRetry={load} emptyText="No payments received yet." />
              ) : rows.map((p) => (
                <tr key={p.id}>
                  <td>{fd(p.paidAt)}</td><td><strong>{p.invoice}</strong></td><td>{etb(p.amount)}</td>
                  <td>{pretty(p.method)}</td><td className="muted">{p.reference || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination meta={meta} onPage={setPage} />
      </div>
    </div>
  );
}