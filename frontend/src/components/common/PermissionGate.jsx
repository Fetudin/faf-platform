import { useAuth } from '../../context/AuthContext';

// perm = "module:ACTION", e.g. "users:CREATE"
export default function PermissionGate({ perm, children, fallback = null }) {
  const { has } = useAuth();
  const [m, a] = perm.split(':');
  return has(m, a) ? children : fallback;
}

export function Forbidden() {
  return (
    <div className="card" style={{ textAlign: 'center', padding: 48 }}>
      <h1>403</h1>
      <p className="muted">You do not have permission to open this page.</p>
    </div>
  );
}

// For routes
export const RequirePerm = ({ perm, children }) => (
  <PermissionGate perm={perm} fallback={<Forbidden />}>{children}</PermissionGate>
);