import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Crown, LogOut, Sparkles } from 'lucide-react';
import type { UserProfile } from '@randomvibz/shared';
import { useAuth } from '../hooks/useAuth';
import { isVerifiedPlusActive } from '../utils/membership';

export interface PlusActiveTemplateProps {
  user: UserProfile;
  children: ReactNode;
  onSwitchToGuest: () => void;
}

/**
 * Placeholder Plus template wrapper rendered ONLY when the backend verifies
 * `user.isPlus === true && new Date(user.plusExpiresAt) > new Date()`.
 *
 * ============================================================================
 * SWAP YOUR CUSTOM PLUS MEMBERSHIP TEMPLATE HERE once Razorpay/Stripe are live!
 * ============================================================================
 */
export function PlusActiveTemplate({
  user,
  children,
  onSwitchToGuest,
}: PlusActiveTemplateProps) {
  const expiresLabel = user.plusExpiresAt
    ? new Date(user.plusExpiresAt).toLocaleString()
    : 'Active';

  return (
    <div data-plus-template="active" className="contents">
      {/* Compact Verified Plus Status Bar (replace or wrap full custom Plus UI below) */}
      <div className="relative z-20 mx-3 sm:mx-6 mt-1.5">
        <div className="max-w-7xl mx-auto px-3.5 py-2 rounded-2xl bg-gradient-to-r from-accent-500/15 via-white/80 to-indigo-500/15 dark:from-accent-500/20 dark:via-slate-900/80 dark:to-indigo-500/20 backdrop-blur-xl border border-accent-300/60 dark:border-accent-400/30 shadow-glass-sm flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-ink">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent-500 text-white font-bold text-[11px]">
              <Crown className="w-3 h-3" aria-hidden="true" />
              Plus {user.plusTier || 'Active'}
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-ink-secondary">
              <Sparkles className="w-3.5 h-3.5 text-accent-500 dark:text-accent-300" aria-hidden="true" />
              Active through {expiresLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/subscription"
              className="px-2.5 py-1 rounded-xl bg-white/85 dark:bg-slate-800/85 border border-white/90 dark:border-white/15 font-semibold text-accent-700 dark:text-accent-200 hover:bg-white dark:hover:bg-slate-800 transition-colors"
            >
              Manage Membership
            </Link>
            <button
              type="button"
              onClick={onSwitchToGuest}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/85 dark:bg-slate-800/85 border border-white/90 dark:border-white/15 font-medium text-ink-secondary hover:text-ink transition-colors"
            >
              <LogOut className="w-3 h-3" aria-hidden="true" />
              <span>Log out / Switch to Anonymous Guest</span>
            </button>
          </div>
        </div>
      </div>

      {children}
    </div>
  );
}

/**
 * Wraps the active page outlet and swaps in `PlusActiveTemplate` strictly when
 * server-verified Plus status is active. Standard Turnstile guests see `children` untouched.
 */
export function MembershipTemplateShell({ children }: { children: ReactNode }) {
  const { user, switchToAnonymousGuest } = useAuth();

  if (user && isVerifiedPlusActive(user)) {
    return (
      <PlusActiveTemplate
        user={user}
        onSwitchToGuest={() => void switchToAnonymousGuest()}
      >
        {children}
      </PlusActiveTemplate>
    );
  }

  return <>{children}</>;
}
