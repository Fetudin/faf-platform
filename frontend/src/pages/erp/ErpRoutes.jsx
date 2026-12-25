import { Route } from 'react-router-dom';
import { RequirePerm } from '../../components/common/PermissionGate';
import ErpList from './ErpList';
import { ERP } from './configs';
import { ERP2 } from './configs2';
import { ERP3 } from './configs3';

const ALL = { ...ERP, ...ERP2, ...ERP3 };

// Called inside <Routes> as {erpRoutes()}
export const erpRoutes = () =>
  Object.entries(ALL).map(([path, config]) => (
    <Route key={path} path={`erp/${path}`} element={<RequirePerm perm={`${config.module}:VIEW`}><ErpList key={path} config={config} /></RequirePerm>} />
  ));