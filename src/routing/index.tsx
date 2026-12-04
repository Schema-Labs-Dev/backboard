import { Suspense } from 'react';
import { lazyPage } from './lazyPage';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import PrivateRoute from './PrivateRoute';
import PublicRoute from './PublicRoute';
import GuestBlockedRoute from './GuestBlockedRoute';
import Spinner from '~/common/components/Spinner';
import AppShell from '~/layout/AppShell';
import config from '~/config';
import { DESIGN_SYSTEM_PATH } from '~/extensions/DesignSystem/routes';

// All pages are lazy-loaded — the router shell renders immediately while page chunks load
const LoginPage = lazyPage(() =>
  import('~/extensions/Auth/containers/LoginPage/LoginPage').then((m) => ({
    default: m.default,
  }))
);
const SignupPage = lazyPage(() =>
  import('~/extensions/Auth/containers/SignupPage/SignupPage').then((m) => ({
    default: m.default,
  }))
);
const WorkspacesPage = lazyPage(() =>
  import('~/extensions/Workspace/containers/WorkspaceListPage/WorkspaceListPage').then((m) => ({
    default: m.default,
  }))
);
const WorkspacePage = lazyPage(() =>
  import('~/extensions/Workspace/containers/WorkspacePage/WorkspacePage').then((m) => ({
    default: m.default,
  }))
);
const BoardsPage = lazyPage(() =>
  import('~/extensions/Board/containers/BoardListPage/BoardListPage').then((m) => ({
    default: m.default,
  }))
);
const BoardPage = lazyPage(() =>
  import('~/extensions/Board/containers/BoardPage/BoardPage').then((m) => ({
    default: m.default,
  }))
);
const NotFoundPage = lazyPage(() =>
  import('~/pages/NotFoundPage').then((m) => ({ default: m.default }))
);
const PluginDocsPage = lazyPage(() =>
  import('~/extensions/DeveloperDocs/containers/PluginDocsPage/PluginDocsPage').then((m) => ({
    default: m.default,
  }))
);
const McpDocsPage = lazyPage(() =>
  import('~/extensions/DeveloperDocs/containers/McpDocsPage/McpDocsPage').then((m) => ({
    default: m.default,
  }))
);
const ApiDocsPage = lazyPage(() =>
  import('~/extensions/DeveloperDocs/containers/ApiDocsPage/ApiDocsPage').then((m) => ({
    default: m.default,
  }))
);
const CliDocsPage = lazyPage(() =>
  import('~/extensions/DeveloperDocs/containers/CliDocsPage/CliDocsPage').then((m) => ({
    default: m.default,
  }))
);
const VerifyEmailPage = lazyPage(() =>
  import('~/extensions/Auth/containers/VerifyEmailPage/VerifyEmailPage').then((m) => ({
    default: m.default,
  }))
);
const ConfirmEmailChangePage = lazyPage(() =>
  import('~/extensions/Auth/containers/ConfirmEmailChangePage/ConfirmEmailChangePage').then(
    (m) => ({
      default: m.default,
    })
  )
);
const ForgotPasswordPage = lazyPage(() =>
  import('~/extensions/Auth/containers/ForgotPasswordPage/ForgotPasswordPage').then((m) => ({
    default: m.default,
  }))
);
const ResetPasswordPage = lazyPage(() =>
  import('~/extensions/Auth/containers/ResetPasswordPage/ResetPasswordPage').then((m) => ({
    default: m.default,
  }))
);
const ProfilePage = lazyPage(() =>
  import('~/extensions/User/containers/ProfilePage/ProfilePage').then((m) => ({
    default: m.default,
  }))
);
const EditProfilePage = lazyPage(() =>
  import('~/extensions/UserProfile/containers/EditProfilePage/EditProfilePage').then((m) => ({
    default: m.default,
  }))
);
const PluginDashboardPage = lazyPage(() =>
  import('~/extensions/Plugins/containers/PluginDashboardPage/PluginDashboardPage').then((m) => ({
    default: m.default,
  }))
);
const StateTransitionsEditorPage = lazyPage(() =>
  import('~/extensions/StateTransitions/containers/StateTransitionsEditorPage').then((m) => ({
    default: m.default,
  }))
);
const PluginRegistryPage = lazyPage(() =>
  import('~/extensions/Plugins/containers/PluginRegistryPage/PluginRegistryPage').then((m) => ({
    default: m.default,
  }))
);
const ApiTokenPage = lazyPage(() =>
  import('~/extensions/ApiToken/containers/ApiTokenPage/ApiTokenPage').then((m) => ({
    default: m.default,
  }))
);
const WebhooksRegisterPage = lazyPage(() =>
  import('~/extensions/Webhooks/containers/WebhooksRegisterPage/WebhooksRegisterPage').then(
    (m) => ({ default: m.default })
  )
);
const BillingPage = lazyPage(() =>
  import('~/extensions/Subscription/containers/BillingPage/BillingPage').then((m) => ({
    default: m.default,
  }))
);
const SubscriptionCheckoutPage = lazyPage(() =>
  import('~/extensions/Subscription/containers/SubscriptionCheckoutPage/SubscriptionCheckoutPage').then(
    (m) => ({ default: m.default })
  )
);
// Backboard: Home and the CRM.
const HomePage = lazyPage(() => import('~/extensions/Crm/containers/HomePage'));
const WorkspaceSettingsPage = lazyPage(() => import('~/extensions/Workspace/containers/WorkspaceSettingsPage'));
const CrmPipelinePage = lazyPage(() => import('~/extensions/Crm/containers/CrmPipelinePage'));
const CrmTablePage = lazyPage(() => import('~/extensions/Crm/containers/CrmTablePage'));
const CrmOrganisationPage = lazyPage(() => import('~/extensions/Crm/containers/CrmOrganisationPage'));
const CrmFollowUpsPage = lazyPage(() => import('~/extensions/Crm/containers/CrmFollowUpsPage'));
const CrmTeamPage = lazyPage(() => import('~/extensions/Crm/containers/CrmTeamPage'));
const QaBoardPage = lazyPage(() => import('~/extensions/Qa/containers/QaBoardPage'));
const QaImportPage = lazyPage(() => import('~/extensions/Qa/containers/QaImportPage'));
const QaBuildPage = lazyPage(() => import('~/extensions/Qa/containers/QaBuildPage'));
const QaRunPage = lazyPage(() => import('~/extensions/Qa/containers/QaRunPage'));

// Lazy-loaded only when the flag is enabled — avoids bundling in production builds.
const DesignSystemPage = config.designSystemEnabled
  ? lazyPage(() =>
      import('~/extensions/DesignSystem/DesignSystemPage').then((m) => ({
        default: m.default,
      }))
    )
  : null;

const LoadingFallback = () => (
  <div className="flex h-screen items-center justify-center bg-bg-base">
    <Spinner size="lg" className="text-primary" />
  </div>
);

export default function AppRouter() {
  return (
    <BrowserRouter>
      <Suspense fallback={<LoadingFallback />}>
        <Routes>
          {/* Public-only routes — redirect if already logged in */}
          <Route element={<PublicRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
          </Route>

          {/* Public route for email verification — accessible without auth */}
          <Route path="/verify-email" element={<VerifyEmailPage />} />

          {/* Public route for email change confirmation — accessible without auth */}
          <Route path="/confirm-email-change" element={<ConfirmEmailChangePage />} />

          {/* Public routes for password reset — accessible without auth */}
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Private routes wrapped in AppShell (sidebar + content) */}
          <Route element={<PrivateRoute />}>
            <Route element={<AppShell />}>
              <Route path="/workspaces" element={<WorkspacesPage />} />
              <Route path="/workspaces/:workspaceId/boards" element={<BoardsPage />} />
              {/* Workspace members/settings page — redirect GUEST users to their boards */}
              <Route element={<GuestBlockedRoute />}>
                <Route path="/workspace/:workspaceId" element={<WorkspacePage />} />
                {/* Home and the CRM: members only, never board guests. */}
                <Route path="/workspaces/:workspaceId/home" element={<HomePage />} />
                <Route path="/workspaces/:workspaceId/settings" element={<WorkspaceSettingsPage />} />
                <Route path="/workspaces/:workspaceId/crm" element={<CrmPipelinePage />} />
                <Route path="/workspaces/:workspaceId/crm/table" element={<CrmTablePage />} />
                <Route path="/workspaces/:workspaceId/crm/o/:orgId" element={<CrmOrganisationPage />} />
                <Route path="/workspaces/:workspaceId/crm/follow-ups" element={<CrmFollowUpsPage />} />
                <Route path="/workspaces/:workspaceId/crm/team" element={<CrmTeamPage />} />
                {/* QA, rebuilt from qa.evoke.black. */}
                <Route path="/workspaces/:workspaceId/qa" element={<QaBoardPage />} />
                <Route path="/workspaces/:workspaceId/qa/new" element={<QaImportPage />} />
                <Route path="/workspaces/:workspaceId/qa/b/:key" element={<QaBuildPage />} />
                <Route path="/workspaces/:workspaceId/qa/r/:runId" element={<QaRunPage />} />
              </Route>
              <Route path="/b/:boardId/:slug?" element={<BoardPage />} />
              <Route path="/b/:boardId/e/state" element={<StateTransitionsEditorPage />} />
              <Route path="/b/:boardId/:slug/e/state" element={<StateTransitionsEditorPage />} />
              <Route path="/c/:cardId/:slug?" element={<BoardPage />} />
              <Route path="/b/:boardId/settings/plugins" element={<PluginDashboardPage />} />
              <Route path="/plugins" element={<PluginRegistryPage />} />
              <Route path="/settings/profile" element={<ProfilePage />} />
              <Route path="/settings/api-tokens" element={<ApiTokenPage />} />
              <Route path="/settings/webhooks" element={<WebhooksRegisterPage />} />
              <Route path="/workspace/:workspaceId/billing" element={<BillingPage />} />
              <Route
                path="/workspace/:workspaceId/checkout"
                element={<SubscriptionCheckoutPage />}
              />
              <Route path="/workspaces/:workspaceId/settings/billing" element={<BillingPage />} />
              <Route
                path="/workspaces/:workspaceId/settings/billing/checkout"
                element={<SubscriptionCheckoutPage />}
              />
              <Route path="/profile/edit" element={<EditProfilePage />} />
              <Route path="/developer/plugins" element={<PluginDocsPage />} />
              <Route path="/developer/mcp" element={<McpDocsPage />} />
              <Route path="/developer/cli" element={<CliDocsPage />} />
              <Route path="/developer/api-docs" element={<ApiDocsPage />} />
              {/* Design System page — only registered when DESIGN_SYSTEM_ENABLED is true (dev by default). */}
              {config.designSystemEnabled && DesignSystemPage && (
                <Route path={DESIGN_SYSTEM_PATH} element={<DesignSystemPage />} />
              )}
            </Route>
          </Route>

          {/* Redirect root to /workspaces (PrivateRoute handles auth check) */}
          <Route element={<PrivateRoute />}>
            <Route path="/" element={<Navigate to="/workspaces" replace />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
