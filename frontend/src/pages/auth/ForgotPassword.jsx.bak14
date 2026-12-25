import { useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../../services/api';
import AuthShell from '../../components/layout/AuthShell';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const r = await api.post('/auth/forgot-password', { email: email.trim() });
      setMsg(r.data.data.message);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Forgot password" subtitle="Enter your email and we will send a reset link.">
      {msg ? (
        <div className="form-ok">{msg}</div>
      ) : (
        <form onSubmit={submit} noValidate>
          {error && <div className="form-error" role="alert">{error}</div>}
          <div className="field">
            <label htmlFor="email">Email</label>
            <input id="email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </div>
          <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }} disabled={busy}>
            {busy ? 'Sending...' : 'Send reset link'}
          </button>
        </form>
      )}
      <p style={{ textAlign: 'center', marginBottom: 0 }}><Link to="/login">Back to sign in</Link></p>
    </AuthShell>
  );
}