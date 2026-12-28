import { useCallback, useEffect, useState } from 'react';
import { FiDownload, FiLogIn, FiLogOut } from 'react-icons/fi';
import api, { errMsg } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../common/Toast';
import { downloadPdf, fetchAll } from '../../lib/pdf';
import { attendanceReport, range, time, todayIso } from '../../lib/attendance';

// Week / month / year picker. `load(from, to)` returns the records for that period.
export function ReportPicker({ load }) {
  const { user } = useAuth();
  const toast = useToast();
  const [kind, setKind] = useState('month');
  const [day, setDay] = useState(todayIso);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const [from, to] = range(kind, day);
      downloadPdf(attendanceReport(await load(from, to), kind, [from, to], user.fullName));
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <div className="row-actions" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
      <select className="input" style={{ width: 'auto' }} value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Report period">
        <option value="week">Weekly</option><option value="month">Monthly</option><option value="year">Yearly</option>
      </select>
      <input type="date" className="input" style={{ width: 'auto' }} value={day} max={todayIso()} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label="Any day in the period" />
      <button type="button" className="btn" disabled={busy} onClick={run}><FiDownload /> {busy ? 'Preparing...' : 'Download PDF'}</button>
    </div>
  );
}

// HR, General Manager and admin: everyone's records.
export const loadStaff = (from) => fetchAll(api, '/hr/attendance', (rows) => String(rows[rows.length - 1].date).slice(0, 10) < from);

// One staff member: their own records, month by month.
export function MyReport() {
  const { user } = useAuth();
  const load = async (from, to) => {
    const months = [];
    for (let d = new Date(`${from.slice(0, 7)}-01T00:00:00Z`); d.toISOString().slice(0, 7) <= to.slice(0, 7); d.setUTCMonth(d.getUTCMonth() + 1)) months.push(d.toISOString().slice(0, 7));
    const [p, ...res] = await Promise.all([api.get('/me/profile'), ...months.map((m) => api.get('/me/attendance', { params: { month: m } }))]);
    return res.flatMap((r) => r.data.data).map((r) => ({ ...r, employeeNo: p.data.data.employeeNo, name: user.fullName }));
  };
  return <ReportPicker load={load} />;
}

// Shown right after sign in. Hidden for accounts that have no employee record.
export default function CheckInCard() {
  const { has, user } = useAuth();
  const toast = useToast();
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const allowed = user.type !== 'DISTRIBUTOR' && has('my_space', 'VIEW');
  const load = useCallback(() => api.get('/me/attendance')
    .then((r) => setD({ rec: r.data.data.find((a) => String(a.date).slice(0, 10) === r.data.meta.today) }))
    .catch(() => setD(null)), []);
  useEffect(() => { if (allowed) load(); }, [allowed, load]);
  if (!allowed || !d) return null;
  const { rec } = d;
  const send = async (path, ok) => {
    setBusy(true);
    try { await api.post(`/me/attendance/${path}`); toast.success(ok); await load(); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Today's attendance</h2>
      <p className="muted">{!rec || !rec.checkIn ? 'You have not checked in yet.' : `In at ${time(rec.checkIn)} (${rec.status})${rec.checkOut ? `, out at ${time(rec.checkOut)}` : ''}. Saved for HR and management.`}</p>
      <div className="row-actions" style={{ flexWrap: 'wrap' }}>
        {(!rec || !rec.checkIn) && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => send('check-in', 'Checked in')}><FiLogIn /> Check in</button>}
        {rec && rec.checkIn && !rec.checkOut && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => send('check-out', 'Checked out')}><FiLogOut /> Check out</button>}
      </div>
    </div>
  );
}
