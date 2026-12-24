import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { LoadingView } from './ui/LoadingView';

export function ProtectedRoute({ children: _children }: { children?: React.ReactNode }) {
  const { isAuthenticated, isLoading, user } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <LoadingView fullScreen label="Checking your session…" />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/membership?auth=1" replace state={{ from: location.pathname }} />;
  }

  if (
    user &&
    (!user.isAdult || !user.onboardingCompleted) &&
    location.pathname !== '/onboarding'
  ) {
    return <Navigate to="/onboarding" replace />;
  }

  return <Outlet />;
}
