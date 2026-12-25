import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { errCode, errMsg } from '../../services/api';
import AuthShell from '../../components/layout/AuthShell';

export default function Login() {
  const { user, loading, login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [needsOtp, setNeedsOtp] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!loading && user) return <Navigate to="/app" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email.trim(), password, needsOtp ? otp : undefined);
      nav((loc.state && loc.state.from) || '/app', { replace: true });
    } catch (err) {
      if (errCode(err) === 'OTP_REQUIRED') setNeedsOtp(true);
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Sign in" subtitle="Staff and distributor access">
      <form onSubmit={submit} noValidate>
        {error && <div className="form-error" role="alert">{error}</div>}
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        {needsOtp && (
          <div className="field">
            <label htmlFor="otp">Authenticator code</label>
            <input id="otp" className="input" inputMode="numeric" maxLength={6} placeholder="6 digits" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} autoFocus />
          </div>
        )}
        <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }} disabled={busy}>
          {busy ? 'Signing in...' : 'Sign in'}
        </button>
        <p style={{ textAlign: 'center', marginBottom: 0 }}><Link to="/forgot-password">Forgot your password?</Link></p>
      </form>
    </AuthShell>
  );
}