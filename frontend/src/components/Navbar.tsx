import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Menu,
  X,
  Video,
  MessageSquare,
  Sparkles,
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

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 12);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const publicLinks = [
    { path: '/match', label: 'Start Matching' },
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

  return (
    <header className="sticky top-0 z-50 px-3 sm:px-6 pt-3">
      <nav
        aria-label="Primary Navigation"
        className={cn(
          'max-w-7xl mx-auto rounded-3xl transition-all duration-300',
          isScrolled
            ? 'glass-strong shadow-glass'
            : 'glass'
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
                    'px-4 py-2 rounded-2xl text-sm font-medium transition-all duration-200',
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

          {/* Desktop Right Actions */}
          <div className="hidden md:flex items-center gap-2.5">
            {isAuthenticated ? (
              <>
                <Link
                  to="/chat/text"
                  className="btn-secondary px-3.5 py-2 text-xs min-h-[38px]"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-accent-600" aria-hidden="true" />
                  <span>Text Chat</span>
                </Link>
                <Link
                  to="/chat/video"
                  className="btn-primary px-4 py-2 text-xs min-h-[38px]"
                >
                  <Video className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Video Chat</span>
                </Link>

                <div className="relative ml-1">
                  <button
                    type="button"
                    onClick={() => setUserMenuOpen((prev) => !prev)}
                    aria-expanded={userMenuOpen}
                    aria-haspopup="menu"
                    className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-2xl bg-white/80 hover:bg-white border border-border shadow-sm transition-all"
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
                    <span className="text-sm font-medium text-ink max-w-[110px] truncate">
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
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="btn-ghost px-4 py-2 text-sm min-h-[40px]"
                >
                  Sign In
                </Link>
                <Link
                  to="/signup"
                  className="btn-primary px-5 py-2.5 text-sm min-h-[40px]"
                >
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>Join Now</span>
                </Link>
              </>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            className="md:hidden p-2.5 rounded-2xl bg-white/75 border border-border text-ink hover:bg-white transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="md:hidden px-4 pb-4 pt-2 border-t border-border/80 space-y-1.5 animate-slide-down">
            {publicLinks.map((link) => (
              <Link
                key={link.path}
                to={link.path}
                onClick={() => setMobileOpen(false)}
                className="block px-4 py-3 rounded-2xl text-sm font-medium text-ink hover:bg-white/80 transition-colors"
              >
                {link.label}
              </Link>
            ))}

            {isAuthenticated ? (
              <div className="pt-2 border-t border-border space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/chat/video"
                    onClick={() => setMobileOpen(false)}
                    className="btn-primary py-3 text-sm"
                  >
                    <Video className="w-4 h-4" />
                    Video
                  </Link>
                  <Link
                    to="/chat/text"
                    onClick={() => setMobileOpen(false)}
                    className="btn-secondary py-3 text-sm"
                  >
                    <MessageSquare className="w-4 h-4 text-accent-600" />
                    Text
                  </Link>
                </div>
                <Link to="/dashboard" onClick={() => setMobileOpen(false)} className="block px-4 py-2.5 rounded-2xl text-sm text-ink hover:bg-white/80">Dashboard</Link>
                <Link to="/profile" onClick={() => setMobileOpen(false)} className="block px-4 py-2.5 rounded-2xl text-sm text-ink hover:bg-white/80">Profile</Link>
                <Link to="/subscription" onClick={() => setMobileOpen(false)} className="block px-4 py-2.5 rounded-2xl text-sm text-ink hover:bg-white/80">Subscription</Link>
                <Link to="/settings" onClick={() => setMobileOpen(false)} className="block px-4 py-2.5 rounded-2xl text-sm text-ink hover:bg-white/80">Settings</Link>
                {isAdmin && (
                  <Link to="/admin" onClick={() => setMobileOpen(false)} className="block px-4 py-2.5 rounded-2xl text-sm font-medium text-accent-700 hover:bg-accent-50">Admin Console</Link>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full text-left px-4 py-2.5 rounded-2xl text-sm font-medium text-red-700 hover:bg-red-50"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="pt-2 border-t border-border grid grid-cols-2 gap-2">
                <Link to="/login" onClick={() => setMobileOpen(false)} className="btn-secondary py-3 text-sm">
                  Sign In
                </Link>
                <Link to="/signup" onClick={() => setMobileOpen(false)} className="btn-primary py-3 text-sm">
                  Join Now
                </Link>
              </div>
            )}
          </div>
        )}
      </nav>
    </header>
  );
}
