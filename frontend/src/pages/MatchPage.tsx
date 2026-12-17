import { ChatEntryPortal } from '../components/ChatEntryPortal';
import { PageTransition } from '../components/ui';

export function MatchPage() {
  return (
    <PageTransition className="relative py-4 sm:py-8">
      <div className="relative z-10 px-2 sm:px-4">
        <ChatEntryPortal />
      </div>
    </PageTransition>
  );
}
