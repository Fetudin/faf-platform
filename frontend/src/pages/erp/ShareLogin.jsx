import Modal from '../../components/common/Modal';
import { useToast } from '../../components/common/Toast';

// 09... or 07... (Ethiopia) becomes 2519... for WhatsApp
const intl = (p) => String(p || '').replace(/\D/g, '').replace(/^0(?=[79])/, '251');

export default function ShareLogin({ share, onClose }) {
  const toast = useToast();
  const text = encodeURIComponent(share.text);
  const copy = () => navigator.clipboard.writeText(share.text).then(() => toast.success('Copied'), () => toast.error('Select the text and copy it'));
  return (
    <Modal title="Approved. Send the login details" onClose={onClose}>
      <p className="muted">{share.emailed ? `Emailed to ${share.email}. You can also send it by SMS.` : 'Email was NOT sent. Send it with one of the buttons now: this message is shown only once.'}</p>
      <textarea className="input" readOnly rows={8} value={share.text} style={{ width: '100%', boxSizing: 'border-box' }} />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
        <a className="btn btn-primary" href={`sms:${share.phone || ''}?body=${text}`}>SMS</a>
        <a className="btn" href={`https://wa.me/${intl(share.phone)}?text=${text}`} target="_blank" rel="noreferrer">WhatsApp</a>
        <a className="btn" href={`mailto:${share.email}?subject=${encodeURIComponent(share.subject)}&body=${text}`}>Email</a>
        <button type="button" className="btn" onClick={copy}>Copy</button>
      </div>
    </Modal>
  );
}
