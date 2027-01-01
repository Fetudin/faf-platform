import Modal from '../../components/common/Modal';

// Fields that are not shown as table columns
const MORE = [['tin', 'TIN'], ['message', 'Message'], ['description', 'Description'], ['body', 'Details'], ['note', 'Note'], ['notes', 'Notes'], ['decisionNote', 'Decision note']];

export default function RecordDetail({ config, row, actions, onClose }) {
  const items = [
    ...config.columns.map((c) => [c.label, c.render(row)]),
    ...MORE.filter(([k]) => typeof row[k] === 'string' && row[k]).map(([k, label]) => [label, row[k]]),
  ];
  return (
    <Modal title="Details" onClose={onClose}>
      {items.map(([label, value]) => (
        <div key={label} style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
          <div className="muted" style={{ fontSize: 12 }}>{label}</div>
          <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{value}</div>
        </div>
      ))}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
        {actions.map((a) => <button key={a.label} className={`btn ${a.danger ? 'btn-danger' : 'btn-primary'}`} onClick={() => { onClose(); a.run(); }}>{a.label}</button>)}
      </div>
    </Modal>
  );
}
