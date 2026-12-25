import { Route } from 'react-router-dom';
import { RequirePerm } from '../../components/common/PermissionGate';
import ErpList from '../erp/ErpList';
import { PORTAL_LISTS } from '../erp/configs3';
import { PortalDashboard, PortalCatalog, PortalOrders, PortalProfile, RequestsPage } from './PortalPages';

const gate = (perm, el) => <RequirePerm perm={perm}>{el}</RequirePerm>;

// Called inside <Routes> as {portalRoutes()}
export const portalRoutes = () => [
  <Route key="pd" path="portal" element={gate('portal:VIEW', <PortalDashboard />)} />,
  <Route key="pc" path="portal/catalog" element={gate('portal:VIEW', <PortalCatalog />)} />,
  <Route key="po" path="portal/orders" element={gate('portal:VIEW', <PortalOrders />)} />,
  <Route key="pp" path="portal/profile" element={gate('portal:VIEW', <PortalProfile />)} />,
  <Route key="pr" path="portal/requests" element={gate('portal:VIEW', <RequestsPage mode="portal" />)} />,
  <Route key="sr" path="erp/requests" element={gate('requests:VIEW', <RequestsPage mode="staff" />)} />,
  ...Object.entries(PORTAL_LISTS).map(([k, c]) => <Route key={`pl-${k}`} path={`portal/${k}`} element={gate('portal:VIEW', <ErpList key={k} config={c} />)} />),
];