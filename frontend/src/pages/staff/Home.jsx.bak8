import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { visibleMenu } from '../../config/menu';

export default function Home() {
  const { user, has } = useAuth();
  const links = visibleMenu(has).filter((i) => i.to && i.to !== '/app');

  return (
    <>
      <div className="page-head"><div><h1>Welcome, {user.fullName}</h1><p className="muted" style={{ margin: 0 }}>{user.roles.join(', ')}</p></div></div>

      {user.type === 'DISTRIBUTOR' && (
        <div className="card">
          <h2>Distributor Portal</h2>
          <p className="muted" style={{ margin: 0 }}>Your orders, invoices and requests will appear here when the distributor portal is released.</p>
        </div>
      )}

      <div className="card">
        <h2>Available to you</h2>
        <div className="row-actions">
          {links.map((l) => (<Link key={l.to} className="btn" to={l.to}><l.icon /> {l.label}</Link>))}
        </div>
        <p className="hint" style={{ marginBottom: 0 }}>This list is built from your permissions. More modules appear here as they are released.</p>
      </div>
    </>
  );
}