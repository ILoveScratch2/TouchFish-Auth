import { Suspense, lazy, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { Loader2 } from "lucide-react";

import { Toaster } from "@/components/ui/toast";
import { SessionProvider } from "@/lib/session";
import { useSiteName } from "@/lib/site";
import { AboutPage } from "@/pages/about";
import { AccountPage } from "@/pages/account";
import { AdminPage } from "@/pages/admin";
import { AuditPage } from "@/pages/audit";
import { AuthorizePage } from "@/pages/authorize";
import { ConnectionsPage } from "@/pages/connections";
import { DeveloperPage } from "@/pages/developer";
import { ForgotPasswordPage } from "@/pages/forgot-password";
import { IntegrationPage } from "@/pages/integration";
import { LoginPage } from "@/pages/login";
import { OidcClientsPage } from "@/pages/admin-clients";
import { OAuthProvidersPage } from "@/pages/oauth-providers";
import { ProtectedLayout } from "@/pages/protected-layout";
import { RegisterPage } from "@/pages/register";
import { ResetPasswordPage } from "@/pages/reset-password";
import { SessionsPage } from "@/pages/sessions";
import { SiteSettingsPage } from "@/pages/site-settings";

const LegalPage = lazy(() =>
  import("@/pages/legal").then((module) => ({ default: module.LegalPage })),
);

function RouteFallback() {
  return (
    <div className="flex h-dvh items-center justify-center">
      <Loader2 className="size-5 animate-spin text-muted-foreground" />
    </div>
  );
}

export default function App() {
  const siteName = useSiteName();
  const location = useLocation();
  const ownTitle = location.pathname.startsWith("/legal/");
  useEffect(() => {
    if (!ownTitle) document.title = siteName;
  }, [siteName, ownTitle]);

  return (
    <MotionConfig reducedMotion="user">
      <SessionProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/authorize" element={<AuthorizePage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route
            path="/legal/terms"
            element={
              <Suspense fallback={<RouteFallback />}>
                <LegalPage kind="terms" />
              </Suspense>
            }
          />
          <Route
            path="/legal/privacy"
            element={
              <Suspense fallback={<RouteFallback />}>
                <LegalPage kind="privacy" />
              </Suspense>
            }
          />
          <Route element={<ProtectedLayout />}>
            <Route path="/account" element={<AccountPage />} />
            <Route path="/account/connections" element={<ConnectionsPage />} />
            <Route path="/account/sessions" element={<SessionsPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/admin/settings" element={<SiteSettingsPage />} />
            <Route path="/admin/oauth" element={<OAuthProvidersPage />} />
            <Route path="/admin/clients" element={<OidcClientsPage />} />
            <Route path="/admin/audit" element={<AuditPage />} />
            <Route path="/admin/integration" element={<IntegrationPage />} />
            {/* 开发者对所有登录用户开放 */}
            <Route path="/developer" element={<DeveloperPage />} />
            <Route
              path="/admin/developer"
              element={<Navigate to="/developer" replace />}
            />
          </Route>
          <Route path="/" element={<Navigate to="/account" replace />} />
          <Route path="*" element={<Navigate to="/account" replace />} />
        </Routes>
        <Toaster />
      </SessionProvider>
    </MotionConfig>
  );
}
