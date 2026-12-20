import { Route } from 'react-router-dom';
import { RequirePerm } from '../../components/common/PermissionGate';
import ErpList from './ErpList';
import { ERP } from './configs';

// Called inside <Routes> as {erpRoutes()}
export const erpRoutes = () =>
  Object.entries(ERP).map(([path, config]) => (
    <Route key={path} path={`erp/${path}`} element={<RequirePerm perm={`${config.module}:VIEW`}><ErpList key={path} config={config} /></RequirePerm>} />
  ));