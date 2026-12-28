const ZONE = 'Africa/Addis_Ababa';
export const todayIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(new Date());
export const time = (d) => (d ? new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: ZONE }) : '-');
const iso = (d) => d.toISOString().slice(0, 10);

// First and last day of the week (Monday to Sunday), month or year that holds `day`.
export function range(kind, day) {
  const a = new Date(`${day}T00:00:00Z`);
  const b = new Date(a);
  if (kind === 'week') { a.setUTCDate(a.getUTCDate() - ((a.getUTCDay() + 6) % 7)); b.setTime(a.getTime()); b.setUTCDate(a.getUTCDate() + 6); }
  else if (kind === 'month') { a.setUTCDate(1); b.setUTCMonth(b.getUTCMonth() + 1, 0); }
  else { a.setUTCMonth(0, 1); b.setUTCMonth(11, 31); }
  return [iso(a), iso(b)];
}

const hours = (r) => (r.checkIn && r.checkOut ? (new Date(r.checkOut) - new Date(r.checkIn)) / 36e5 : 0);

export function attendanceReport(rows, kind, [from, to], by) {
  const list = rows.map((r) => ({ ...r, day: String(r.date).slice(0, 10) })).filter((r) => r.day >= from && r.day <= to)
    .sort((x, y) => x.day.localeCompare(y.day) || String(x.name).localeCompare(String(y.name)));
  const people = {};
  list.forEach((r) => {
    const p = people[`${r.employeeNo} ${r.name}`] || (people[`${r.employeeNo} ${r.name}`] = { PRESENT: 0, LATE: 0, ABSENT: 0, LEAVE: 0, open: 0, h: 0 });
    p[r.status] = (p[r.status] || 0) + 1;
    if (r.checkIn && !r.checkOut) p.open += 1;
    p.h += hours(r);
  });
  return {
    title: `${{ week: 'Weekly', month: 'Monthly', year: 'Yearly' }[kind]} Attendance Report`,
    subtitle: `${from} to ${to}. Times are Ethiopian local time. Days with no record are not listed.`,
    by,
    tables: [
      { title: 'Summary', columns: ['Employee', 'On time', 'Late', 'Absent', 'Leave', 'No check-out', 'Hours'],
        rows: Object.entries(people).map(([n, p]) => [n, p.PRESENT, p.LATE, p.ABSENT, p.LEAVE, p.open, p.h.toFixed(1)]) },
      { title: 'Daily records', columns: ['Date', 'Employee', 'In', 'Out', 'Hours', 'Status'],
        rows: list.map((r) => [r.day, `${r.employeeNo} ${r.name}`, time(r.checkIn), time(r.checkOut), hours(r) ? hours(r).toFixed(1) : '-', r.status]) },
    ],
  };
}
