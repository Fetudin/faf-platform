import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

// Distributor accounts never see the staff dashboard. They go to their own portal.
export default function DistributorRedirect({ children }) {
  const { user } = useAuth();
  if (user && user.type === 'DISTRIBUTOR') return <Navigate to="/app/portal" replace />;
  return children;
}