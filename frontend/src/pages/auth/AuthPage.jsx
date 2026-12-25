import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { FiMail, FiLock, FiEye, FiEyeOff, FiUser, FiPhone, FiArrowLeft, FiCheckCircle, FiAlertCircle, FiInfo, FiShield } from 'react-icons/fi';
import { FcGoogle } from 'react-icons/fc';
import { useAuth } from '../../context/AuthContext';
import api, { errCode, errMsg } from '../../services/api';
import { mockRegister, REGISTER_IS_DEMO } from './mockRegister';
import './auth.css';

// Put your photos in frontend/public/auth/. Missing files simply show the dark gradient.
const IMAGES = ['/auth/bg-1.jpg', '/auth/bg-2.jpg', '/auth/bg-3.jpg'];
const PATHS = { login: '/login', register: '/register', forgot: '/forgot-password' };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^(\+251|251|0)?[79]\d{8}$/;
let lastSlide = 0; // keeps the picture when switching between login and sign-up

// ---------- small pieces ----------
function Field({ id, label, icon: Icon, error, right, ...props }) {
  return (
    <div className={`fa-field ${error ? 'has-error' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <div className="fa-input">
        <Icon className="fa-ico" aria-hidden="true" />
        <input id={id} aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} {...props} />
        {right}
      </div>
      {error && <span id={`${id}-err`} className="fa-err" role="alert">{error}</span>}
    </div>
  );
}

function PasswordField({ id, label, error, ...props }) {
  const [show, setShow] = useState(false);
  return (
    <Field id={id} label={label} icon={FiLock} error={error} type={show ? 'text' : 'password'} {...props}
      right={<button type="button" className="fa-eye" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <FiEyeOff /> : <FiEye />}</button>} />
  );
}

function strength(pw) {
  let s = 0;
  if (pw.length >= 8) s += 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s += 1;
  if (/\d/.test(pw)) s += 1;
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 12) s += 1;
  return s;
}
function Meter({ pw }) {
  if (!pw) return null;
  const s = strength(pw);
  return (
    <div className="fa-meter" aria-live="polite">
      <div className={`fa-meter-bars s${s}`}><i /><i /><i /><i /></div>
      <small>Password strength: {['Too weak', 'Weak', 'Fair', 'Good', 'Strong'][s]}</small>
    </div>
  );
}

function Note({ note }) {
  if (!note) return null;
  const Icon = note.type === 'success' ? FiCheckCircle : note.type === 'error' ? FiAlertCircle : FiInfo;
  return <div className={`fa-note ${note.type}`} role={note.type === 'error' ? 'alert' : 'status'}><Icon /><span>{note.text}</span></div>;
}

function GoogleButton({ push }) {
  return (
    <>
      <div className="fa-or">or</div>
      <button type="button" className="fa-btn ghost" onClick={() => push('info', 'Google sign-in is not available yet.')}><FcGoogle size={20} /> Continue with Google</button>
    </>
  );
}

// ---------- forms ----------
function LoginForm({ go, push }) {
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const saved = localStorage.getItem('faf_remember_email') || '';
  const [email, setEmail] = useState(saved);
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [remember, setRemember] = useState(!!saved);
  const [needsOtp, setNeedsOtp] = useState(false);
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (!EMAIL_RE.test(email.trim())) er.email = 'Enter a valid email address';
    if (!password) er.password = 'Enter your password';
    if (needsOtp && !/^\d{6}$/.test(otp)) er.otp = 'Enter the 6-digit code';
    setErrs(er);
    if (Object.keys(er).length) return;
    setBusy(true); push(null);
    try {
      await login(email.trim(), password, needsOtp ? otp : undefined); // existing auth logic, unchanged
      if (remember) localStorage.setItem('faf_remember_email', email.trim()); else localStorage.removeItem('faf_remember_email');
      nav((loc.state && loc.state.from) || '/app', { replace: true });
    } catch (err) {
      if (errCode(err) === 'OTP_REQUIRED') { setNeedsOtp(true); push('info', errMsg(err)); } else push('error', errMsg(err));
    } finally { setBusy(false); }
  };

  return (
    <form className="fa-form" onSubmit={submit} noValidate>
      <h2 className="fa-title">Welcome back</h2>
      <p className="fa-sub">Sign in to the FAF platform.</p>
      <Field id="l-email" label="Email" icon={FiMail} type="email" autoComplete="username" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} error={errs.email} autoFocus={!saved} />
      <PasswordField id="l-pw" label="Password" autoComplete="current-password" placeholder="Your password" value={password} onChange={(e) => setPassword(e.target.value)} error={errs.password} />
      {needsOtp && <Field id="l-otp" label="Authenticator code" icon={FiShield} inputMode="numeric" maxLength={6} placeholder="6 digits" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} error={errs.otp} autoFocus />}
      <div className="fa-row">
        <label className="fa-check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Remember me</label>
        <button type="button" className="fa-link" onClick={() => go('forgot')}>Forgot password?</button>
      </div>
      <button className={`fa-btn ${busy ? 'busy' : ''}`} disabled={busy}>{busy ? 'Signing in' : 'Log in'}</button>
      <GoogleButton push={push} />
      <p className="fa-foot">New to FAF? <button type="button" className="fa-link" onClick={() => go('register')}>Register here</button></p>
    </form>
  );
}

function RegisterForm({ go, push }) {
  const [v, setV] = useState({ fullName: '', email: '', phone: '', password: '', confirm: '', terms: false });
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setV({ ...v, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (v.fullName.trim().length < 2) er.fullName = 'Enter your full name';
    if (!EMAIL_RE.test(v.email.trim())) er.email = 'Enter a valid email address';
    if (!PHONE_RE.test(v.phone.replace(/[\s-]/g, ''))) er.phone = 'Use an Ethiopian number, e.g. +251 9XX XXX XXX';
    if (v.password.length < 8 || !/[a-z]/.test(v.password) || !/[A-Z]/.test(v.password) || !/\d/.test(v.password)) er.password = 'At least 8 characters with upper case, lower case and a number';
    if (v.confirm !== v.password) er.confirm = 'Passwords do not match';
    if (!v.terms) er.terms = 'Please accept the terms to continue';
    setErrs(er);
    if (Object.keys(er).length) return;
    setBusy(true); push(null);
    try {
      await mockRegister({ fullName: v.fullName.trim(), email: v.email.trim(), phone: v.phone.trim(), password: v.password }); // replace later
      push('success', REGISTER_IS_DEMO ? 'Demo mode: sign-up is not connected yet, so no account was created. Distributors can apply through the website.' : 'Account created. You can log in now.');
      setV({ fullName: '', email: '', phone: '', password: '', confirm: '', terms: false });
    } catch (err) { push('error', errMsg(err)); } finally { setBusy(false); }
  };

  return (
    <form className="fa-form" onSubmit={submit} noValidate>
      <h2 className="fa-title">Create account</h2>
      <p className="fa-sub">Join the FAF platform in a minute.</p>
      <Field id="r-name" label="Full name" icon={FiUser} autoComplete="name" placeholder="Abebe Kebede" value={v.fullName} onChange={set('fullName')} error={errs.fullName} autoFocus />
      <div className="fa-grid2">
        <Field id="r-email" label="Email" icon={FiMail} type="email" autoComplete="email" placeholder="you@company.com" value={v.email} onChange={set('email')} error={errs.email} />
        <Field id="r-phone" label="Phone" icon={FiPhone} type="tel" autoComplete="tel" placeholder="+251 9XX XXX XXX" value={v.phone} onChange={set('phone')} error={errs.phone} />
      </div>
      <PasswordField id="r-pw" label="Password" autoComplete="new-password" placeholder="Create a password" value={v.password} onChange={set('password')} error={errs.password} />
      <Meter pw={v.password} />
      <PasswordField id="r-pw2" label="Confirm password" autoComplete="new-password" placeholder="Repeat the password" value={v.confirm} onChange={set('confirm')} error={errs.confirm} />
      <div className="fa-row" style={{ marginBottom: errs.terms ? 6 : 22 }}>
        <label className="fa-check"><input type="checkbox" checked={v.terms} onChange={set('terms')} /> <span>I agree to the <Link to="/terms" target="_blank">Terms</Link> and <Link to="/privacy" target="_blank">Privacy Policy</Link></span></label>
      </div>
      {errs.terms && <span className="fa-err" role="alert" style={{ marginBottom: 14 }}>{errs.terms}</span>}
      <button className={`fa-btn ${busy ? 'busy' : ''}`} disabled={busy}>{busy ? 'Creating account' : 'Create account'}</button>
      <p className="fa-foot"><button type="button" className="fa-link" onClick={() => go('login')}><FiArrowLeft style={{ verticalAlign: '-2px' }} /> Back to login</button></p>
    </form>
  );
}

function ForgotForm({ go, push }) {
  const [email, setEmail] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!EMAIL_RE.test(email.trim())) return setErr('Enter a valid email address');
    setErr(''); setBusy(true); push(null);
    try {
      const r = await api.post('/auth/forgot-password', { email: email.trim() }); // existing endpoint, unchanged
      push('success', r.data.data.message);
    } catch (ex) { push('error', errMsg(ex)); } finally { setBusy(false); }
  };
  return (
    <form className="fa-form" onSubmit={submit} noValidate>
      <h2 className="fa-title">Reset password</h2>
      <p className="fa-sub">Enter your email and we will send you a link to choose a new password.</p>
      <Field id="f-email" label="Email" icon={FiMail} type="email" autoComplete="email" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} error={err} autoFocus />
      <button className={`fa-btn ${busy ? 'busy' : ''}`} disabled={busy} style={{ marginTop: 8 }}>{busy ? 'Sending' : 'Send reset link'}</button>
      <p className="fa-foot"><button type="button" className="fa-link" onClick={() => go('login')}><FiArrowLeft style={{ verticalAlign: '-2px' }} /> Back to login</button></p>
    </form>
  );
}

// ---------- page ----------
export default function AuthPage({ mode: initial = 'login' }) {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const root = useRef(null);
  const [slide, setSlide] = useState(lastSlide);
  const [logoOk, setLogoOk] = useState(true);
  const [note, setNote] = useState(null);
  const mode = Object.keys(PATHS).find((k) => PATHS[k] === loc.pathname) || initial;

  useEffect(() => { lastSlide = slide; }, [slide]);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const id = setInterval(() => setSlide((s) => (s + 1) % IMAGES.length), 7000);
    return () => clearInterval(id);
  }, []);

  // subtle parallax (mouse only, one update per frame)
  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia('(pointer: coarse)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let raf = 0;
    const move = (e) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.setProperty('--px', ((e.clientX / window.innerWidth) * 2 - 1).toFixed(3));
        el.style.setProperty('--py', ((e.clientY / window.innerHeight) * 2 - 1).toFixed(3));
      });
    };
    window.addEventListener('mousemove', move);
    return () => { window.removeEventListener('mousemove', move); cancelAnimationFrame(raf); };
  }, []);

  if (!loading && user) return <Navigate to="/app" replace />;

  const push = (type, text) => setNote(type ? { type, text } : null);
  const go = (m) => { setNote(null); nav(PATHS[m], { replace: true, state: loc.state }); };
  const Form = mode === 'register' ? RegisterForm : mode === 'forgot' ? ForgotForm : LoginForm;

  return (
    <div className="fa-auth" ref={root}>
      <div className="fa-slides" aria-hidden="true">
        {IMAGES.map((src, i) => <div key={src} className={`fa-slide ${i === slide ? 'on' : ''}`} style={{ backgroundImage: `url(${src})` }} />)}
      </div>
      <div className="fa-shade" /><div className="fa-grain" /><div className="fa-divider" />

      <section className="fa-left">
        <Link to="/" className="fa-brand" aria-label="FAF Sanitary, back to website">
          {logoOk ? <img className="fa-logo-img" src="/logo.png" alt="FAF" onError={() => setLogoOk(false)} /> : <span className="fa-logo-mark">FAF</span>}
          <span><strong>FAF Sanitary</strong><small>Manufacturing PLC</small></span>
        </Link>
        <div className="fa-hero">
          <span className="fa-eyebrow">Made in Ethiopia</span>
          <h1>Redefining Comfort.<br /><em>Elevating Everyday Living.</em></h1>
          <p>FAF Sanitary Manufacturing PLC designs and produces toilets, basins, bathtubs, taps, pipes and fittings, built to last and tested for quality before they reach your home or project.</p>
        </div>
        <div className="fa-meta">
          <div className="fa-dots">{IMAGES.map((s, i) => <button key={s} className={i === slide ? 'on' : ''} onClick={() => setSlide(i)} aria-label={`Show picture ${i + 1}`} />)}</div>
          <span>&copy; {new Date().getFullYear()} FAF Sanitary Manufacturing PLC</span>
        </div>
      </section>

      <section className="fa-right">
        <div className="fa-panel">
          <Note note={note} />
          <Form key={mode} go={go} push={push} />
        </div>
      </section>
    </div>
  );
}