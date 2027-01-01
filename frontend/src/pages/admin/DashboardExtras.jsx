import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import useOpenNotification from '../../hooks/useOpenNotification';

const QUICK = [
  ['New order / invoices', '/app/sales', 'sales:VIEW'],
  ['Stock in / out', '/app/inventory', 'inventory:VIEW'],
  ['Production orders', '/app/erp/production/orders', 'production:VIEW'],
  ['Purchase requests', '/app/erp/procurement/requests', 'procurement:VIEW'],
  ['Distributor requests', '/app/erp/requests', 'requests:VIEW'],
  ['Attendance', '/app/erp/hr/attendance', 'hr:VIEW'],
  ['Add user', '/app/admin/users', 'users:CREATE'],
];
const OPEN = ['REQUESTED', 'APPROVED', 'IN_PRODUCTION', 'READY', 'SHIPPED'];
const words = (s) => String(s || '').replace(/_/g, ' ').toLowerCase();

// Read-only panels. Each one is shown only to people who already have access to that data.
function useList(url, params, on) {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    if (!on) return;
    api.get(url, { params }).then((r) => setRows(Array.isArray(r.data.data) ? r.data.data : [])).catch(() => {});
  }, [url, on]);
  return rows;
}

function Panel({ title, to, rows, empty, render }) {
  return (
    <div className="card" style={{ padding: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
        <strong>{title}</strong>{to && <Link to={to}>View all</Link>}
      </div>
      {rows.length === 0 && <p className="muted" style={{ margin: 0 }}>{empty}</p>}
      {rows.map((r, i) => <div key={r.id || i} style={{ padding: '7px 0', borderTop: '1px solid var(--border)', fontSize: 13 }}>{render(r)}</div>)}
    </div>
  );
}

export default function DashboardExtras() {
  const { has } = useAuth();
  const openNotification = useOpenNotification();
  const can = (p) => has(...p.split(':'));
  const sales = has('sales', 'VIEW');
  const audit = has('audit', 'VIEW');
  const orders = useList('/sales/orders', { limit: 50 }, sales).filter((o) => OPEN.includes(o.status)).slice(0, 5);
  const notes = useList('/notifications', undefined, true).slice(0, 5);
  const activity = useList('/audit-logs', { limit: 6 }, audit).slice(0, 6);

  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, margin: '14px 0' }}>
        {QUICK.filter((a) => can(a[2])).map(([label, to]) => <Link key={to} to={to} className="btn btn-sm">{label}</Link>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14, marginBottom: 14 }}>
        {sales && <Panel title="Pending orders" to="/app/sales" rows={orders} empty="No pending orders"
          render={(o) => <><strong>{o.number}</strong> <span className="muted">{(o.distributor && o.distributor.name) || (o.customer && o.customer.name) || ''} · {words(o.status)}</span></>} />}
        <Panel title="Notifications" rows={notes} empty="You are all caught up"
          render={(n) => <div role="button" tabIndex={0} style={{ cursor: 'pointer' }} onClick={() => openNotification(n)} onKeyDown={(e) => e.key === 'Enter' && openNotification(n)}><strong>{n.title}</strong><br /><span className="muted">{n.body}</span></div>} />
        {audit && <Panel title="Recent activity" to="/app/admin/audit" rows={activity} empty="No activity yet"
          render={(a) => <>{(a.user && a.user.fullName) || 'System'} <span className="muted">· {words(a.action)} {a.entity} · {new Date(a.createdAt).toLocaleString()}</span></>} />}
      </div>
    </>
  );
}
