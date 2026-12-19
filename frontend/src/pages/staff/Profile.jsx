import { useState } from 'react';
import api, { TOKEN_KEY, errMsg } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/common/Toast';

export default function Profile() {
  const { user, refresh } = useAuth();
  const toast = useToast();
  const [info, setInfo] = useState({ fullName: user.fullName, phone: user.phone || '', locale: user.locale });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [setup, setSetup] = useState(null);
  const [otp, setOtp] = useState('');
  const [offForm, setOffForm] = useState({ password: '', otp: '' });
  const [busy, setBusy] = useState('');

  const run = (name, fn) => async (e) => {
    e && e.preventDefault();
    setBusy(name);
    try { await fn(); } catch (err) { toast.error(errMsg(err)); } finally { setBusy(''); }
  };

  const saveInfo = run('info', async () => {
    await api.patch('/auth/me', { fullName: info.fullName, phone: info.phone ? info.phone : null, locale: info.locale });
    await refresh();
    toast.success('Profile updated');
  });

  const changePw = run('pw', async () => {
    const r = await api.post('/auth/change-password', pw);
    localStorage.setItem(TOKEN_KEY, r.data.data.token); // old tokens stop working after a change
    setPw({ currentPassword: '', newPassword: '' });
    toast.success('Password changed');
  });

  const start2fa = run('2fa', async () => { setSetup((await api.post('/auth/2fa/setup')).data.data); });
  const enable2fa = run('2fa', async () => {
    await api.post('/auth/2fa/enable', { otp });
    setSetup(null); setOtp('');
    await refresh();
    toast.success('Two-factor authentication enabled');
  });
  const disable2fa = run('2fa', async () => {
    await api.post('/auth/2fa/disable', offForm);
    setOffForm({ password: '', otp: '' });
    await refresh();
    toast.success('Two-factor authentication disabled');
  });

  return (
    <>
      <div className="page-head"><div><h1>My Profile</h1><p className="muted" style={{ margin: 0 }}>{user.email} · {user.roles.join(', ') || 'No role'}</p></div></div>

      <form className="card" onSubmit={saveInfo} style={{ maxWidth: 640 }}>
        <h2>Personal details</h2>
        <div className="field"><label htmlFor="n">Full name</label><input id="n" className="input" value={info.fullName} onChange={(e) => setInfo({ ...info, fullName: e.target.value })} required /></div>
        <div className="grid-2">
          <div className="field"><label htmlFor="p">Phone</label><input id="p" className="input" placeholder="+251 9XX XXX XXX" value={info.phone} onChange={(e) => setInfo({ ...info, phone: e.target.value })} /></div>
          <div className="field"><label htmlFor="l">Language</label>
            <select id="l" className="input" value={info.locale} onChange={(e) => setInfo({ ...info, locale: e.target.value })}><option value="en">English</option><option value="am">Amharic</option></select>
          </div>
        </div>
        <button className="btn btn-primary" disabled={busy === 'info'}>{busy === 'info' ? 'Saving...' : 'Save'}</button>
      </form>

      <form className="card" onSubmit={changePw} style={{ maxWidth: 640 }}>
        <h2>Change password</h2>
        <div className="grid-2">
          <div className="field"><label htmlFor="cp">Current password</label><input id="cp" className="input" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required /></div>
          <div className="field"><label htmlFor="np">New password</label><input id="np" className="input" type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required /></div>
        </div>
        <button className="btn btn-primary" disabled={busy === 'pw'}>{busy === 'pw' ? 'Saving...' : 'Change password'}</button>
      </form>

      <div className="card" style={{ maxWidth: 640 }}>
        <h2>Two-factor authentication {user.twoFactorEnabled && <span className="badge green">On</span>}</h2>
        {user.twoFactorEnabled ? (
          <form onSubmit={disable2fa}>
            <p className="muted">To turn it off, confirm with your password and a current code.</p>
            <div className="grid-2">
              <div className="field"><label htmlFor="d1">Password</label><input id="d1" className="input" type="password" value={offForm.password} onChange={(e) => setOffForm({ ...offForm, password: e.target.value })} required /></div>
              <div className="field"><label htmlFor="d2">Code</label><input id="d2" className="input" inputMode="numeric" maxLength={6} value={offForm.otp} onChange={(e) => setOffForm({ ...offForm, otp: e.target.value.replace(/\D/g, '') })} required /></div>
            </div>
            <button className="btn btn-danger" disabled={busy === '2fa'}>Disable 2FA</button>
          </form>
        ) : setup ? (
          <form onSubmit={enable2fa}>
            <p>In Google Authenticator (or any TOTP app) choose "Enter a setup key" and type this key:</p>
            <pre className="json">{setup.secret}</pre>
            <div className="field"><label htmlFor="o">Then enter the 6-digit code it shows</label><input id="o" className="input" inputMode="numeric" maxLength={6} style={{ maxWidth: 180 }} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} required /></div>
            <button className="btn btn-primary" disabled={busy === '2fa'}>Enable 2FA</button>
          </form>
        ) : (
          <>
            <p className="muted">Adds a 6-digit code from your phone when you sign in. Recommended for administrators.</p>
            <button className="btn btn-primary" onClick={start2fa} disabled={busy === '2fa'}>Set up 2FA</button>
          </>
        )}
      </div>
    </>
  );
}