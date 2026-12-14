import { lazy, Suspense } from 'react';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { SocketProvider } from './context/SocketContext';
import { WorkspacesProvider } from './context/WorkspacesContext';
import { GuestOnly, RequireAdmin, RequireAuth } from './components/layout/Guards';
import AppLayout from './components/layout/AppLayout';
import PublicLayout from './pages/public/PublicLayout';
import Landing from './pages/public/Landing';
import Login from './pages/auth/Login';
import Signup from './pages/auth/Signup';
import { ForgotPassword, ResetPassword, VerifyEmail } from './pages/auth/PasswordPages';
import { Button, Spinner } from './components/ui';

// Heavier, chart- and dnd-based screens load on demand
const Pricing = lazy(() => import('./pages/public/Pricing'));
const Dashboard = lazy(() => import('./pages/app/Dashboard'));
const WorkspacePage = lazy(() => import('./pages/app/workspace/WorkspacePage'));
const ProjectBoard = lazy(() => import('./pages/app/project/ProjectBoard'));
const Invitations = lazy(() => import('./pages/app/Invitations'));
const InvitationLanding = lazy(() => import('./pages/app/Invitations').then((m) => ({ default: m.InvitationLanding })));
const Billing = lazy(() => import('./pages/app/Billing'));
const AccountSettings = lazy(() => import('./pages/app/AccountSettings'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const AdminOverview = lazy(() => import('./pages/admin/AdminOverview'));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers'));
const AdminSubscriptions = lazy(() => import('./pages/admin/AdminBilling').then((m) => ({ default: m.AdminSubscriptions })));
const AdminTransactions = lazy(() => import('./pages/admin/AdminBilling').then((m) => ({ default: m.AdminTransactions })));
const AdminPlans = lazy(() => import('./pages/admin/AdminPlans'));
const AdminWorkspaces = lazy(() => import('./pages/admin/AdminMonitor').then((m) => ({ default: m.AdminWorkspaces })));
const AdminActivity = lazy(() => import('./pages/admin/AdminMonitor').then((m) => ({ default: m.AdminActivity })));
const AdminReports = lazy(() => import('./pages/admin/AdminMonitor').then((m) => ({ default: m.AdminReports })));

const Loading = () => <div className="grid min-h-[40vh] place-items-center"><Spinner /></div>;

function NotFound() {
  return (
    <div className="grid min-h-[60vh] place-items-center px-6 text-center">
      <div><p className="font-display text-6xl font-semibold">404</p><p className="mt-2 text-muted">This page doesn't exist or you don't have access to it.</p><Link to="/dashboard"><Button className="mt-6">Go to dashboard</Button></Link></div>
    </div>
  );
}

function AuthedApp({ children }) {
  return <RequireAuth><SocketProvider><WorkspacesProvider>{children}</WorkspacesProvider></SocketProvider></RequireAuth>;
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Suspense fallback={<Loading />}>
              <Routes>
                <Route element={<PublicLayout />}>
                  <Route path="/" element={<Landing />} />
                  <Route path="/pricing" element={<Pricing />} />
                </Route>
                <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
                <Route path="/signup" element={<GuestOnly><Signup /></GuestOnly>} />
                <Route path="/forgot-password" element={<GuestOnly><ForgotPassword /></GuestOnly>} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/verify-email" element={<VerifyEmail />} />

                <Route element={<AuthedApp><AppLayout /></AuthedApp>}>
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/workspaces/:workspaceId" element={<WorkspacePage />} />
                  <Route path="/workspaces/:workspaceId/:tab" element={<WorkspacePage />} />
                  <Route path="/projects/:projectId" element={<ProjectBoard />} />
                  <Route path="/invitations" element={<Invitations />} />
                  <Route path="/invitations/:token" element={<InvitationLanding />} />
                  <Route path="/billing" element={<Billing />} />
                  <Route path="/settings" element={<AccountSettings />} />
                </Route>

                <Route path="/admin" element={<RequireAdmin><AdminLayout /></RequireAdmin>}>
                  <Route index element={<AdminOverview />} />
                  <Route path="users" element={<AdminUsers />} />
                  <Route path="subscriptions" element={<AdminSubscriptions />} />
                  <Route path="transactions" element={<AdminTransactions />} />
                  <Route path="plans" element={<AdminPlans />} />
                  <Route path="workspaces" element={<AdminWorkspaces />} />
                  <Route path="activity" element={<AdminActivity />} />
                  <Route path="reports" element={<AdminReports />} />
                </Route>
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
