import { useNavigate } from 'react-router-dom';
import api from '../services/api';

// Some saved notifications point to pages that moved or never existed
const FIXED = {
  '/app/cms/distributor-applications': '/app/erp/distributors/applications',
  '/app/distributor-requests': '/app/erp/requests',
  '/app/finance/expenses': '/app/erp/finance/expenses',
  '/app/procurement/requests': '/app/erp/procurement/requests',
  '/app/procurement/orders': '/app/erp/procurement/orders',
  '/app/inventory/low-stock': '/app/inventory',
  '/app/messages': '/app/erp/internal/messages',
};

// Marks it read and opens its page; "find" lets a list open the matching record
export default function useOpenNotification() {
  const navigate = useNavigate();
  return (n) => {
    if (n.id) api.patch(`/notifications/${n.id}/read`).catch(() => {});
    if (n.link) navigate(FIXED[n.link] || n.link, { state: { find: `${n.title || ''} ${n.body || ''}` } });
  };
}
