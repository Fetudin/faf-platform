import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './routes/ProtectedRoute';
import AppLayout from './components/layout/AppLayout';
import PublicLayout from './components/layout/PublicLayout';
import { RequirePerm } from './components/common/PermissionGate';
import Login from './pages/auth/Login';
import ForgotPassword from './pages/auth/ForgotPassword';
import Register from './pages/auth/Register';
import ResetPassword from './pages/auth/ResetPassword';
import StaffHome from './pages/staff/Home';
import Profile from './pages/staff/Profile';
import Users from './pages/admin/Users';
import Roles from './pages/admin/Roles';
import AuditLog from './pages/admin/AuditLog';
import Settings from './pages/admin/Settings';
import PortalLayout from './components/portal/PortalLayout';
import DistributorRedirect from './routes/DistributorRedirect';
import PortalDashboard from './pages/portal/Dashboard';
import PortalCatalog from './pages/portal/Catalog';
import PortalOrders from './pages/portal/Orders';
import PortalInvoices from './pages/portal/Invoices';
import PortalRequests from './pages/portal/Requests';
import PortalPaymentHistory from './pages/portal/PaymentHistory';
import PortalAccountStatement from './pages/portal/AccountStatement';
import PortalCompany from './pages/portal/Company';
import PortalTeam from './pages/portal/Team';
import DistributorRequests from './pages/admin/DistributorRequests';
import Sales from './pages/admin/Sales';
import Distributors from './pages/admin/Distributors';
import Inventory from './pages/admin/Inventory';
import Warehouse3D from './pages/admin/Warehouse3D';
import Overview from './pages/admin/Overview';
import { erpRoutes } from './pages/erp/ErpRoutes';
import { portalRoutes } from './pages/portal/PortalRoutes';
import MySpace from './pages/staff/MySpace';
import CrudPage from './pages/admin/cms/CrudPage';
import { RESOURCES } from './pages/admin/cms/resources';
import InboxPage from './pages/admin/cms/InboxPage';
import { INBOXES } from './pages/admin/cms/inboxes';
import SiteSettings from './pages/admin/cms/SiteSettings';
import PublicHome from './pages/public/Home';
import ContentPage from './pages/public/ContentPage';
import Products from './pages/public/Products';
import ProductDetail from './pages/public/ProductDetail';
import Projects from './pages/public/Projects';
import News from './pages/public/News';
import NewsDetail from './pages/public/NewsDetail';
import Careers from './pages/public/Careers';
import JobDetail from './pages/public/JobDetail';
import BecomeDistributor from './pages/public/BecomeDistributor';
import PublicDistributors from './pages/public/Distributors';
import Contact from './pages/public/Contact';
import Faq from './pages/public/Faq';

const cms = (perm, el) => <RequirePerm perm={perm}>{el}</RequirePerm>;

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<PublicHome />} />
        <Route path="about" element={<ContentPage slug="about" />} />
        <Route path="privacy" element={<ContentPage slug="privacy" />} />
        <Route path="terms" element={<ContentPage slug="terms" />} />
        <Route path="products" element={<Products />} />
        <Route path="products/:slug" element={<ProductDetail />} />
        <Route path="projects" element={<Projects />} />
        <Route path="news" element={<News />} />
        <Route path="news/:slug" element={<NewsDetail />} />
        <Route path="careers" element={<Careers />} />
        <Route path="careers/:slug" element={<JobDetail />} />
        <Route path="become-a-distributor" element={<BecomeDistributor />} />
        <Route path="distributors" element={<PublicDistributors />} />
        <Route path="contact" element={<Contact />} />
        <Route path="faq" element={<Faq />} />
      </Route>

      <Route path="/login" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/register" element={<Register />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      <Route path="/app" element={<ProtectedRoute><DistributorRedirect><AppLayout /></DistributorRedirect></ProtectedRoute>}>
        <Route index element={<StaffHome />} />
        <Route path="profile" element={<Profile />} />
        <Route path="distributor-requests" element={cms('requests:VIEW', <DistributorRequests />)} />
        <Route path="sales" element={cms('sales:VIEW', <Sales />)} />
        <Route path="inventory" element={cms('inventory:VIEW', <Inventory />)} />
        <Route path="warehouse-3d" element={cms('inventory:VIEW', <Warehouse3D />)} />
        <Route path="overview" element={cms('reports:VIEW', <Overview />)} />
        <Route path="admin/users" element={cms('users:VIEW', <Users />)} />
        <Route path="admin/roles" element={cms('roles:VIEW', <Roles />)} />
        <Route path="admin/audit" element={cms('audit:VIEW', <AuditLog />)} />
        <Route path="admin/settings" element={cms('settings:VIEW', <Settings />)} />
        {Object.entries(RESOURCES).map(([key, config]) => (
          <Route key={key} path={`cms/${key}`} element={cms('cms:VIEW', <CrudPage key={key} config={config} />)} />
        ))}
        {Object.entries(INBOXES).map(([key, config]) => (
          <Route key={key} path={`cms/${key}`} element={cms('cms:VIEW', <InboxPage key={key} config={config} />)} />
        ))}
        <Route path="my-space" element={cms('my_space:VIEW', <MySpace />)} />
        {portalRoutes()}
        {erpRoutes()}
        <Route path="cms/site-settings" element={cms('cms:VIEW', <SiteSettings />)} />
      </Route>

            <Route path="/app/portal" element={<ProtectedRoute><PortalLayout /></ProtectedRoute>}>
        <Route index element={<PortalDashboard />} />
        <Route path="catalog" element={<PortalCatalog />} />
        <Route path="orders" element={<PortalOrders />} />
        <Route path="invoices" element={<PortalInvoices />} />
        <Route path="requests" element={<PortalRequests />} />
        <Route path="payment-history" element={<PortalPaymentHistory />} />
        <Route path="account-statement" element={<PortalAccountStatement />} />
        <Route path="company" element={<PortalCompany />} />
        <Route path="team" element={<PortalTeam />} />
        <Route path="profile" element={<Profile />} />
      </Route><Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}