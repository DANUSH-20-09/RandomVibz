import { lazy, Suspense } from 'react';
const RefundPolicyPage = lazy(() => import('./pages/RefundPolicyPage').then((m) => ({ default: m.RefundPolicyPage })));
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { ThemeProvider } from './hooks/useTheme';
import { GeoProvider } from './hooks/useGeoLocation';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AdminRoute } from './components/AdminRoute';
import { ErrorBoundary, LoadingView } from './components/ui';

import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { SignupPage } from './pages/SignupPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { NotFoundPage } from './pages/NotFoundPage';

const MatchPage = lazy(() => import('./pages/MatchPage').then((m) => ({ default: m.MatchPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const TextChatPage = lazy(() => import('./pages/TextChatPage').then((m) => ({ default: m.TextChatPage })));
const VideoChatPage = lazy(() => import('./pages/VideoChatPage').then((m) => ({ default: m.VideoChatPage })));
const MembershipPage = lazy(() => import('./pages/MembershipPage').then((m) => ({ default: m.MembershipPage })));
const SubscriptionPage = lazy(() => import('./pages/SubscriptionPage').then((m) => ({ default: m.SubscriptionPage })));
const PaymentPage = lazy(() => import('./pages/PaymentPage').then((m) => ({ default: m.PaymentPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const SafetyPage = lazy(() => import('./pages/SafetyPage').then((m) => ({ default: m.SafetyPage })));
const HelpPage = lazy(() => import('./pages/HelpPage').then((m) => ({ default: m.HelpPage })));
const AboutPage = lazy(() => import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import('./pages/TermsPage').then((m) => ({ default: m.TermsPage })));
const GuidelinesPage = lazy(() => import('./pages/GuidelinesPage').then((m) => ({ default: m.GuidelinesPage })));

function AppRoutes() {
  const { isAuthenticated, user } = useAuth();
  const postAuthRoute = user && (!user.isAdult || !user.onboardingCompleted) ? '/onboarding' : '/dashboard';

  return (
    <Suspense fallback={<LoadingView fullScreen label="Loading RandomVibz…" />}>
      <Routes>
        <Route element={<Layout />}>
          {/* Instant Access Public Chat & Info Pages (no login gate required) */}
          <Route path="/" element={<HomePage />} />
          <Route path="/match" element={<MatchPage />} />
          <Route path="/explore" element={<Navigate to="/match" replace />} />
          <Route path="/chat/text" element={<TextChatPage />} />
          <Route path="/chat/video" element={<VideoChatPage />} />

          {/* Optional Account Auth Pages */}
          <Route
            path="/login"
            element={isAuthenticated && !user?.username?.startsWith('guest_') ? <Navigate to={postAuthRoute} replace /> : <LoginPage />}
          />
          <Route
            path="/signup"
            element={isAuthenticated && !user?.username?.startsWith('guest_') ? <Navigate to={postAuthRoute} replace /> : <SignupPage />}
          />

          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/membership" element={<MembershipPage />} />
          <Route path="/safety" element={<SafetyPage />} />
          <Route path="/guidelines" element={<GuidelinesPage />} />
          <Route path="/help" element={<HelpPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/refund-policy" element={<RefundPolicyPage />} />

          <Route
            path="/onboarding"
            element={isAuthenticated ? <OnboardingPage /> : <Navigate to="/login" replace />}
          />

          {/* Account & Billing Pages (require signed account) */}
          <Route element={<ProtectedRoute />}>
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/subscription" element={<SubscriptionPage />} />
            <Route path="/payment" element={<PaymentPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>

          {/* Admin & Moderation Routes */}
          <Route element={<AdminRoute />}>
            <Route path="/admin" element={<AdminPage />} />
          </Route>

          {/* Friendly 404 */}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <GeoProvider>
            <AppRoutes />
          </GeoProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
