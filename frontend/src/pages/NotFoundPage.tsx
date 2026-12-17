import { Link } from 'react-router-dom';
import { Compass, Home } from 'lucide-react';
import { GlassCard, GlassBadge, PageTransition } from '../components/ui';

export function NotFoundPage() {
  return (
    <PageTransition className="py-16">
      <div className="max-w-lg mx-auto">
        <GlassCard variant="elevated" padding="lg" className="text-center space-y-5">
          <GlassBadge tone="accent" className="mx-auto">
            404 · Page Not Found
          </GlassBadge>
          <div className="mx-auto w-14 h-14 rounded-2xl bg-cream border border-border flex items-center justify-center">
            <Compass className="w-7 h-7 text-accent-600" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink">
            This room does not exist
          </h1>
          <p className="text-sm text-ink-secondary leading-relaxed">
            The link you opened may have moved or expired. Return to RandomVibz home or jump straight into matching.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link to="/" className="btn-primary px-5 py-2.5 text-sm">
              <Home className="w-4 h-4" />
              Back to Home
            </Link>
            <Link to="/match" className="btn-secondary px-5 py-2.5 text-sm">
              Choose Chat Mode
            </Link>
          </div>
        </GlassCard>
      </div>
    </PageTransition>
  );
}
