import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { UserRole } from '@randomvibz/shared';
import { LoadingView } from './ui/LoadingView';

export function AdminRoute({ children: _children }: { children?: React.ReactNode }) {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) {
    return <LoadingView fullScreen label="Verifying admin access…" />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/membership?auth=1" replace state={{ from: window.location.pathname }} />;
  }

  const userRole = user?.role;
  if (userRole !== UserRole.ADMIN && userRole !== UserRole.MODERATOR) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}