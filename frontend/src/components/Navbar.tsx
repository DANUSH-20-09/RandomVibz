import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Menu,
  X,
  Video,
  MessageSquare,
  User,
  Settings,
  Shield,
  CreditCard,
  LogOut,
  ChevronDown,
  LayoutDashboard,
} from 'lucide-react';
import { UserRole } from '@randomvibz/shared';
import { useAuth } from '../hooks/useAuth';
import { BrandLogo } from './BrandLogo';
import { cn } from './ui/tokens';

export function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  const { data: onlineData } = useQuery<{ onlineUsers: number }>({
    queryKey: ['metrics', 'online'],
    queryFn: async () => {
      const res = await fetch('/api/metrics/online');
      const json = await res.json();
      return json?.data ?? { onlineUsers: 0 };
    },
    refetchInterval: 30000,
  });

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 12);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const publicLinks = [
    { path: '/chat/video', label: 'Video' },
    { path: '/chat/text', label: 'Text' },
    { path: '/membership', label: 'Membership' },
    { path: '/safety', label: 'Safety' },
    { path: '/contact', label: 'Contact' },
  ];

  const handleLogout = async () => {
    setUserMenuOpen(false);
    setMobileOpen(false);
    await logout();
    navigate('/');
  };

  const isAdmin = user?.role === UserRole.ADMIN || user?.role === UserRole.MODERATOR;
  const isGuestUser = user?.username?.startsWith('guest_');

  return (
    <header className="sticky top-0 z-50 px-3 sm:px-6 pt-3">
      <nav
        aria-label="Primary Navigation"
        className={cn(
          'max-w-7xl mx-auto rounded-3xl transition-all duration-300',
          isScrolled ? 'glass-strong shadow-glass' : 'glass'
        )}
      >
        <div className="px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <BrandLogo />

          {/* Desktop Center Navigation */}
          <div className="hidden md:flex items-center gap-1">
            {publicLinks.map((link) => {
              const active = location.pathname === link.path;
              return (
                <Link
                  key={link.path}
                  to={link.path}
                  className={cn(
                    'px-3.5 py-2 rounded-2xl text-sm font-medium transition-all duration-200',
                    active
                      ? 'bg-accent-50 text-accent-700 border border-accent-200/70'
                      : 'text-ink-secondary hover:text-ink hover:bg-white/70'
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
          </div>

          {/* Desktop Right Status & Optional Account Menu */}
          <div className="hidden md:flex items-center gap-2.5">
            <span
              title="Real active WebSocket connections"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/85 border border-border text-xs font-semibold text-emerald-700 shadow-sm"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>{onlineData?.onlineUsers ?? 0} online</span>
            </span>

            {isAuthenticated && !isGuestUser ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  aria-expanded={userMenuOpen}
                  aria-haspopup="menu"
                  className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-2xl bg-white/85 hover:bg-white border border-border shadow-sm transition-all"
                >
                  {user?.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.displayName || user.username}
                      className="w-7 h-7 rounded-xl object-cover"
                    />
                  ) : (
                    <span className="w-7 h-7 rounded-xl bg-accent-100 text-accent-700 flex items-center justify-center text-xs font-semibold">
                      {(user?.displayName || user?.username || 'U')[0].toUpperCase()}
                    </span>
                  )}
                  <span className="text-sm font-medium text-ink max-w-[100px] truncate">
                    {user?.displayName || user?.username}
                  </span>
                  <ChevronDown className="w-4 h-4 text-ink-secondary" aria-hidden="true" />
                </button>

                {userMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-56 glass-strong rounded-2xl p-2 shadow-glass-lg border border-border z-50"
                  >
                    <Link
                      to="/dashboard"
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-ink hover:bg-cream transition-colors"
                    >
                      <LayoutDashboard className="w-4 h-4 text-accent-600" />
                      <span>Dashboard</span>
                    </Link>
                    <Link
                      to="/profile"
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-ink hover:bg-cream transition-colors"
                    >
                      <User className="w-4 h-4 text-ink-secondary" />
                      <span>Profile</span>
                    </Link>
                    <Link
                      to="/subscription"
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-ink hover:bg-cream transition-colors"
                    >
                      <CreditCard className="w-4 h-4 text-ink-secondary" />
                      <span>Subscription</span>
                    </Link>
                    <Link
                      to="/settings"
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-ink hover:bg-cream transition-colors"
                    >
                      <Settings className="w-4 h-4 text-ink-secondary" />
                      <span>Settings</span>
                    </Link>
                    {isAdmin && (
                      <Link
                        to="/admin"
                        role="menuitem"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-accent-700 font-medium hover:bg-accent-50 transition-colors"
                      >
                        <Shield className="w-4 h-4" />
                        <span>Admin Console</span>
                      </Link>
                    )}
                    <div className="my-1.5 border-t border-border" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-red-700 hover:bg-red-50 transition-colors text-left"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                to="/login"
                className="btn-secondary px-4 py-2 text-xs min-h-[38px]"
              >
                Google Sign In
              </Link>
            )}
          </div>

          {/* Mobile Right Status & Menu Button */}
          <div className="md:hidden flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/85 border border-border text-[11px] font-semibold text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>{onlineData?.onlineUsers ?? 0}</span>
            </span>

            <button
              type="button"
              className="p-2.5 rounded-2xl bg-white/75 border border-border text-ink hover:bg-white transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="md:hidden px-4 pb-4 pt-2 border-t border-border/80 space-y-2 animate-slide-down">
            <div className="grid grid-cols-2 gap-2">
              <Link
                to="/chat/video"
                onClick={() => setMobileOpen(false)}
                className="btn-primary py-3 text-sm"
              >
                <Video className="w-4 h-4" />
                Video Chat
              </Link>
              <Link
                to="/chat/text"
                onClick={() => setMobileOpen(false)}
                className="btn-secondary py-3 text-sm"
              >
                <MessageSquare className="w-4 h-4 text-accent-600" />
                Text Chat
              </Link>
            </div>
            <Link to="/membership" onClick={() => setMobileOpen(false)} className="block px-4 py-2.5 rounded-2xl text-sm text-ink hover:bg-white/80">Membership</Link>
            <Link to="/safety" onClick={() => setMobileOpen(false)} className="block px-4 py-2.5 rounded-2xl text-sm text-ink hover:bg-white/80">Safety</Link>
            <Link to="/contact" onClick={() => setMobileOpen(false)} className="block px-4 py-2.5 rounded-2xl text-sm text-ink hover:bg-white/80">Contact</Link>
            {isAuthenticated && !isGuestUser ? (
              <>
                <Link to="/dashboard" onClick={() => setMobileOpen(false)} className="block px-4 py-2.5 rounded-2xl text-sm text-ink hover:bg-white/80">Dashboard</Link>
                <Link to="/settings" onClick={() => setMobileOpen(false)} className="block px-4 py-2.5 rounded-2xl text-sm text-ink hover:bg-white/80">Settings</Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full text-left px-4 py-2.5 rounded-2xl text-sm font-medium text-red-700 hover:bg-red-50"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <Link to="/login" onClick={() => setMobileOpen(false)} className="block px-4 py-2.5 rounded-2xl text-sm font-medium text-accent-700 hover:bg-accent-50">
                Optional Google Sign In
              </Link>
            )}
          </div>
        )}
      </nav>
    </header>
  );
}
