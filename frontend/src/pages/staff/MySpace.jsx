import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../../services/api';
import { useToast } from '../../components/common/Toast';
import { MyReport } from '../../components/attendance/Attendance';
import FormModal from '../erp/FormModal';
import { Status, money, day } from '../erp/ErpList';

const tm = (d) => (d ? new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '-');
const g = (u) => api.get(u).then((r) => r.data).catch((e) => ({ data: [], meta: {}, error: errMsg(e) }));

export default function MySpace() {
  const toast = useToast();
  const [d, setD] = useState({ profile: null, att: [], leaves: [], slips: [], tasks: [], today: '', error: '' });
  const [leaveForm, setLeaveForm] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [p, a, l, s, t] = await Promise.all([g('/me/profile'), g('/me/attendance'), g('/me/leaves'), g('/me/payslips'), g('/me/tasks')]);
    setD({ profile: p.error ? null : p.data, att: a.data || [], leaves: l.data || [], slips: s.data || [], tasks: t.data || [], today: (a.meta && a.meta.today) || '', error: p.error || '' });
  }, []);
  useEffect(() => { load(); }, [load]);

  const call = async (fn, okMsg) => {
    setBusy(true);
    try { await fn(); toast.success(okMsg); await load(); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const rec = d.att.find((a) => String(a.date).slice(0, 10) === d.today);
  const p = d.profile;

  return (
    <>
      <div className="page-head"><div><h1>My Space</h1><p className="muted" style={{ margin: 0 }}>Your attendance, leave, payslips and tasks.</p></div></div>
      {d.error && <div className="form-error">{d.error}</div>}

      {p && (
        <div className="card">
          <h2>{p.jobTitle} <span className="muted">({p.employeeNo})</span></h2>
          <p className="muted">{p.department.name}{p.shift ? ` · Shift ${p.shift.name} ${p.shift.startTime}-${p.shift.endTime}` : ''}</p>
          <div className="row-actions">
            <button className="btn btn-primary" disabled={busy || (rec && rec.checkIn)} onClick={() => call(() => api.post('/me/attendance/check-in'), 'Checked in')}>Check in</button>
            <button className="btn" disabled={busy || !rec || !rec.checkIn || rec.checkOut} onClick={() => call(() => api.post('/me/attendance/check-out'), 'Checked out')}>Check out</button>
            <span className="muted">{rec ? `Today: ${rec.status}, in ${tm(rec.checkIn)}${rec.checkOut ? `, out ${tm(rec.checkOut)}` : ''}` : 'Not checked in today'}</span>
          </div>
        </div>
      )}

      <div className="card">
        <div className="page-head" style={{ marginBottom: 8 }}><h2 style={{ margin: 0 }}>Leave</h2>{p && <button className="btn btn-primary btn-sm" onClick={() => setLeaveForm(true)}>Request leave</button>}</div>
        {p && <p className="muted">{p.balances.map((b) => `${b.name}: ${b.remaining} of ${b.total} days left`).join('  ·  ')}</p>}
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Type</th><th>From</th><th>To</th><th>Days</th><th>Status</th><th /></tr></thead>
          <tbody>
            {d.leaves.length === 0 ? <tr><td colSpan={6} className="state-cell">No leave requests yet.</td></tr> : d.leaves.map((l) => (
              <tr key={l.id}><td>{l.type}</td><td>{day(l.startDate)}</td><td>{day(l.endDate)}</td><td>{l.days}</td><td><Status v={l.status} /></td>
                <td>{['PENDING', 'APPROVED'].includes(l.status) && <button className="btn btn-sm" disabled={busy} onClick={() => call(() => api.post(`/me/leaves/${l.id}/cancel`), 'Cancelled')}>Cancel</button>}</td></tr>
            ))}
          </tbody>
        </table></div>
      </div>

      <div className="card">
        <h2>My tasks</h2>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Task</th><th>From</th><th>Priority</th><th>Due</th><th>Status</th><th /></tr></thead>
          <tbody>
            {d.tasks.length === 0 ? <tr><td colSpan={6} className="state-cell">No tasks assigned.</td></tr> : d.tasks.map((t) => (
              <tr key={t.id}><td><strong>{t.title}</strong><br /><span className="muted">{t.description}</span></td><td>{t.from}</td><td>{t.priority}</td><td>{day(t.dueDate)}</td><td><Status v={t.status} /></td>
                <td><div className="row-actions">
                  {t.status === 'TODO' && <button className="btn btn-sm" disabled={busy} onClick={() => call(() => api.patch(`/internal/tasks/${t.id}`, { status: 'IN_PROGRESS' }), 'Started')}>Start</button>}
                  {t.status !== 'DONE' && <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => call(() => api.patch(`/internal/tasks/${t.id}`, { status: 'DONE' }), 'Done')}>Done</button>}
                </div></td></tr>
            ))}
          </tbody>
        </table></div>
      </div>

      <div className="card">
        <h2>My payslips</h2>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Month</th><th>Basic</th><th>Gross</th><th>Income tax</th><th>Pension (7%)</th><th>Net pay</th></tr></thead>
          <tbody>
            {d.slips.length === 0 ? <tr><td colSpan={6} className="state-cell">No approved payslips yet.</td></tr> : d.slips.map((s) => (
              <tr key={s.id}><td>{s.period}</td><td>{money(s.basic)}</td><td>{money(s.gross)}</td><td>{money(s.incomeTax)}</td><td>{money(s.pensionEmployee)}</td><td><strong>{money(s.net)}</strong></td></tr>
            ))}
          </tbody>
        </table></div>
      </div>

      <div className="card">
        <h2>Attendance this month</h2>
        <MyReport />
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Date</th><th>In</th><th>Out</th><th>Status</th></tr></thead>
          <tbody>
            {d.att.length === 0 ? <tr><td colSpan={4} className="state-cell">No records this month.</td></tr> : d.att.map((a) => (
              <tr key={a.id}><td>{day(a.date)}</td><td>{tm(a.checkIn)}</td><td>{tm(a.checkOut)}</td><td>{a.status}</td></tr>
            ))}
          </tbody>
        </table></div>
      </div>

      {leaveForm && (
        <FormModal title="Request leave" submitText="Send request" onClose={() => setLeaveForm(false)}
          onSubmit={async (v) => { await api.post('/me/leaves', v); toast.success('Request sent'); load(); }}
          fields={[
            { name: 'leaveTypeId', label: 'Leave type', type: 'select', lookup: 'leave-types' },
            { name: 'startDate', label: 'From', type: 'date' }, { name: 'endDate', label: 'To', type: 'date' }, { name: 'reason', label: 'Reason', type: 'text' },
          ]} />
      )}
    </>
  );
}