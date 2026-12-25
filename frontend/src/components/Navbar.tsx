import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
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
  Sun,
  Moon,
} from 'lucide-react';
import { UserRole } from '@randomvibz/shared';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { useOnlineCount } from '../hooks/useOnlineCount';
import { BrandLogo } from './BrandLogo';
import { cn } from './ui/tokens';

export function ThemeTogglePill({ compact = false }: { compact?: boolean }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Switch between light and dark theme"
      aria-pressed={isDark}
      className={cn(
        'relative inline-flex items-center rounded-full border p-1 transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500',
        compact ? 'h-8 w-14' : 'h-9 w-[62px]',
        isDark
          ? 'bg-slate-800/85 border-white/15 shadow-glass-sm'
          : 'bg-cream/90 border-white/90 shadow-glass-sm hover:bg-white'
      )}
    >
      <span className="sr-only">{isDark ? 'Switch to light mode' : 'Switch to dark mode'}</span>
      <span className="w-full flex items-center justify-between px-1 text-[11px] pointer-events-none">
        <Sun className={cn('w-3.5 h-3.5 transition-colors', !isDark ? 'text-amber-500' : 'text-slate-400')} />
        <Moon className={cn('w-3.5 h-3.5 transition-colors', isDark ? 'text-accent-300' : 'text-slate-400')} />
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'absolute top-1 left-1 rounded-full shadow-sm flex items-center justify-center transition-transform duration-300',
          compact ? 'w-6 h-6' : 'w-7 h-7',
          isDark
            ? `${compact ? 'translate-x-6' : 'translate-x-7'} bg-accent-500 text-white`
            : 'translate-x-0 bg-white text-amber-500'
        )}
      >
        {isDark ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
      </span>
    </button>
  );
}

export function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isMembershipSession, switchToAnonymousGuest } = useAuth();
  const onlineUsers = useOnlineCount();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 12);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const publicLinks = [
    { path: '/chat/video', label: 'Video' },
    { path: '/chat/text', label: 'Text' },
    { path: '/membership', label: 'Membership' },
  ];

  const handleLogout = async () => {
    setUserMenuOpen(false);
    setMobileOpen(false);
    await switchToAnonymousGuest();
    navigate('/');
  };

  const isAdmin = user?.role === UserRole.ADMIN || user?.role === UserRole.MODERATOR;
  const showMembershipDropdown = isMembershipSession;

  return (
    <header className="sticky top-0 z-50 px-3 sm:px-6 pt-3">
      <nav
        aria-label="Primary Navigation"
        className={cn(
          'max-w-7xl mx-auto rounded-3xl transition-all duration-300',
          isScrolled ? 'glass-strong shadow-glass' : 'glass'
        )}
      >
        <div className="px-3 md:px-4 lg:px-6 h-16 flex items-center justify-between gap-2 lg:gap-4">
          <div className="shrink-0">
            <BrandLogo />
          </div>

          {/* Desktop Center Navigation */}
          <div className="hidden md:flex items-center gap-1 lg:gap-2 shrink-0">
            {publicLinks.map((link) => {
              const active = location.pathname === link.path;
              return (
                <Link
                  key={link.path}
                  to={link.path}
                  className={cn(
                    'px-3 md:px-3.5 lg:px-5 py-2 rounded-2xl text-[15px] lg:text-base font-medium whitespace-nowrap transition-all duration-200',
                    active
                      ? 'bg-accent-50 dark:bg-accent-500/20 text-accent-700 dark:text-accent-200 border border-accent-200/70 dark:border-accent-400/30'
                      : 'text-ink-secondary hover:text-ink hover:bg-white/70 dark:hover:bg-slate-800/60'
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
          </div>

          {/* Desktop Right Status, Theme Toggle & Dashboard CTA */}
          <div className="hidden md:flex items-center gap-1.5 lg:gap-2.5 shrink-0">
            <span
              title="Real active WebSocket connections"
              className="inline-flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-full bg-cream/90 dark:bg-slate-800/80 backdrop-blur-md border border-white/85 dark:border-white/15 text-xs font-semibold text-emerald-700 dark:text-emerald-400 shadow-glass-sm whitespace-nowrap shrink-0"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              <span>{onlineUsers} online</span>
            </span>

            <ThemeTogglePill />

            {showMembershipDropdown ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  aria-expanded={userMenuOpen}
                  aria-haspopup="menu"
                  className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-2xl bg-cream/90 dark:bg-slate-800/80 hover:bg-white dark:hover:bg-slate-800 border border-white/85 dark:border-white/15 shadow-glass-sm transition-all"
                >
                  {user?.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.displayName || user.username}
                      className="w-7 h-7 rounded-xl object-cover"
                    />
                  ) : (
                    <span className="w-7 h-7 rounded-xl bg-accent-100 dark:bg-accent-500/25 text-accent-700 dark:text-accent-200 flex items-center justify-center text-xs font-semibold">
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
                    className="absolute right-0 mt-2 w-56 glass-strong rounded-2xl p-2 shadow-glass-lg border border-white/85 dark:border-white/15 z-50"
                  >
                    <Link
                      to="/dashboard"
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-ink hover:bg-cream dark:hover:bg-slate-800 transition-colors"
                    >
                      <LayoutDashboard className="w-4 h-4 text-accent-600 dark:text-accent-400" />
                      <span>Dashboard</span>
                    </Link>
                    <Link
                      to="/profile"
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-ink hover:bg-cream dark:hover:bg-slate-800 transition-colors"
                    >
                      <User className="w-4 h-4 text-ink-secondary" />
                      <span>Profile</span>
                    </Link>
                    <Link
                      to="/subscription"
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-ink hover:bg-cream dark:hover:bg-slate-800 transition-colors"
                    >
                      <CreditCard className="w-4 h-4 text-ink-secondary" />
                      <span>Subscription</span>
                    </Link>
                    <Link
                      to="/settings"
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-ink hover:bg-cream dark:hover:bg-slate-800 transition-colors"
                    >
                      <Settings className="w-4 h-4 text-ink-secondary" />
                      <span>Settings</span>
                    </Link>
                    {isAdmin && (
                      <Link
                        to="/admin"
                        role="menuitem"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-accent-700 dark:text-accent-300 font-medium hover:bg-accent-50 dark:hover:bg-accent-500/20 transition-colors"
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
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-red-700 dark:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-950/60 transition-colors text-left"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Log out / Switch to Guest</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                to="/dashboard"
                className="btn-secondary px-3 lg:px-4 py-2 text-xs lg:text-sm font-medium min-h-[38px] gap-1.5 whitespace-nowrap shrink-0"
              >
                <LayoutDashboard className="w-4 h-4 text-accent-600 dark:text-accent-400 shrink-0" aria-hidden="true" />
                <span>Dashboard</span>
              </Link>
            )}
          </div>

          {/* Mobile Right Status, Theme Switch & Menu Button */}
          <div className="md:hidden flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cream/90 dark:bg-slate-800/80 border border-white/85 dark:border-white/15 shadow-glass-sm text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>{onlineUsers}</span>
            </span>

            <ThemeTogglePill compact />

            <button
              type="button"
              className="p-2.5 rounded-2xl bg-cream/85 dark:bg-slate-800/80 border border-white/85 dark:border-white/15 shadow-glass-sm text-ink hover:bg-white dark:hover:bg-slate-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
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
                <MessageSquare className="w-4 h-4 text-accent-600 dark:text-accent-400" />
                Text Chat
              </Link>
            </div>
            <Link to="/membership" onClick={() => setMobileOpen(false)} className="block px-4 py-2.5 rounded-2xl text-[15px] font-medium text-ink hover:bg-white/80 dark:hover:bg-slate-800/80">Membership</Link>
            {showMembershipDropdown ? (
              <>
                <Link to="/dashboard" onClick={() => setMobileOpen(false)} className="flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-medium text-ink hover:bg-white/80 dark:hover:bg-slate-800/80">
                  <LayoutDashboard className="w-4 h-4 text-accent-600 dark:text-accent-400" aria-hidden="true" />
                  <span>Dashboard</span>
                </Link>
                <Link to="/settings" onClick={() => setMobileOpen(false)} className="block px-4 py-2.5 rounded-2xl text-sm text-ink hover:bg-white/80 dark:hover:bg-slate-800/80">Settings</Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full text-left px-4 py-2.5 rounded-2xl text-sm font-medium text-red-700 dark:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-950/60"
                >
                  Log out / Switch to Guest
                </button>
              </>
            ) : (
              <Link to="/dashboard" onClick={() => setMobileOpen(false)} className="flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-medium text-accent-700 dark:text-accent-300 hover:bg-accent-50 dark:hover:bg-accent-500/20">
                <LayoutDashboard className="w-4 h-4" aria-hidden="true" />
                <span>Dashboard</span>
              </Link>
            )}
          </div>
        )}
      </nav>
    </header>
  );
}
