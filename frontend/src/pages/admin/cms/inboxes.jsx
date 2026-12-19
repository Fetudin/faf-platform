const STATUSES = ['NEW', 'REVIEWING', 'SHORTLISTED', 'APPROVED', 'REJECTED', 'HIRED'];
const STATUS_FILTER = STATUSES.map((s) => ({ value: s, label: s }));
const when = (d) => new Date(d).toLocaleString();
const Row = ({ k, children }) => <div className="detail-row"><b>{k}</b> {children || '-'}</div>;
const L = (o) => (o && (o.en || o.am)) || '';
const status = (r) => <span className={`badge ${['APPROVED', 'HIRED'].includes(r.status) ? 'green' : r.status === 'REJECTED' ? 'red' : 'blue'}`}>{r.status}</span>;

export const INBOXES = {
  'contact-messages': {
    title: 'Contact messages', subtitle: 'Messages sent from the website contact form.', endpoint: '/cms/contact-messages', readFlag: true,
    filter: { key: 'isRead', all: 'All messages', options: [{ value: 'false', label: 'Unread only' }, { value: 'true', label: 'Read' }] },
    columns: [
      { label: 'From', render: (r) => <><strong>{r.name}</strong><br /><span className="muted">{r.email}</span></> },
      { label: 'Subject', render: (r) => r.subject || (r.message || '').slice(0, 60) },
      { label: 'Received', render: (r) => when(r.createdAt) },
      { label: 'Status', render: (r) => <span className={`badge ${r.isRead ? '' : 'blue'}`}>{r.isRead ? 'Read' : 'New'}</span> },
    ],
    detailTitle: (r) => `Message from ${r.name}`,
    detail: (r) => (<>
      <Row k="Email"><a href={`mailto:${r.email}`}>{r.email}</a></Row>
      <Row k="Phone">{r.phone}</Row><Row k="Subject">{r.subject}</Row><Row k="Received">{when(r.createdAt)}</Row>
      <p className="pre-wrap">{r.message}</p>
    </>),
  },
  'job-applications': {
    title: 'Job applications', subtitle: 'Applications from the Careers page.', endpoint: '/cms/job-applications', statuses: STATUSES, noteField: 'notes',
    filter: { key: 'status', all: 'All statuses', options: STATUS_FILTER },
    columns: [
      { label: 'Applicant', render: (r) => <><strong>{r.fullName}</strong><br /><span className="muted">{r.email}</span></> },
      { label: 'Position', render: (r) => L(r.job && r.job.title) },
      { label: 'Received', render: (r) => when(r.createdAt) }, { label: 'Status', render: status },
    ],
    detailTitle: (r) => `Application: ${r.fullName}`,
    detail: (r) => (<>
      <Row k="Position">{L(r.job && r.job.title)}</Row>
      <Row k="Email"><a href={`mailto:${r.email}`}>{r.email}</a></Row><Row k="Phone">{r.phone}</Row>
      <Row k="CV">{r.cvUrl && <a href={r.cvUrl} target="_blank" rel="noreferrer">Open CV</a>}</Row>
      {r.coverLetter && <p className="pre-wrap">{r.coverLetter}</p>}
    </>),
  },
  'distributor-applications': {
    title: 'Distributor requests', subtitle: 'Applications from the Become a Distributor page. Approved distributors are created in the Distributors module (Phase 7).', endpoint: '/cms/distributor-applications', statuses: STATUSES, noteField: 'decisionNote',
    filter: { key: 'status', all: 'All statuses', options: STATUS_FILTER },
    columns: [
      { label: 'Company', render: (r) => <><strong>{r.companyName}</strong><br /><span className="muted">{r.contactName}</span></> },
      { label: 'Region', render: (r) => r.region || '-' }, { label: 'Received', render: (r) => when(r.createdAt) }, { label: 'Status', render: status },
    ],
    detailTitle: (r) => `Distributor request: ${r.companyName}`,
    detail: (r) => (<>
      <Row k="Contact">{r.contactName}</Row><Row k="Email"><a href={`mailto:${r.email}`}>{r.email}</a></Row>
      <Row k="Phone">{r.phone}</Row><Row k="TIN">{r.tin}</Row><Row k="Region">{r.region}</Row>
      {r.message && <p className="pre-wrap">{r.message}</p>}
    </>),
  },
};