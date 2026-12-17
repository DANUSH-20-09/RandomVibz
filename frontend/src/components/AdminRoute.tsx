import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { UserRole } from '@randomvibz/shared';

export function AdminRoute({ children: _children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-dark-500">
        <div className="animate-spin-slow text-primary-400">
          <svg className="w-12 h-12 animate-spin" fill="none" viewBox="0 0 24 24" aria-hidden="true">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: window.location.pathname }} />;
  }

  // Check if user has admin or moderator role
  // Note: We need to extend the UserProfile type to include role
  const userRole = (user as any)?.role;
  if (userRole !== UserRole.ADMIN && userRole !== UserRole.MODERATOR) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}