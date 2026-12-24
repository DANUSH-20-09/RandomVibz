import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { ScenicBackground } from './ui';
import { MembershipTemplateShell } from './MembershipTemplateShell';
import { TurnstileEntryGate } from './TurnstileEntryGate';

export function Layout() {
  const { pathname } = useLocation();
  const isChatWorkspace = pathname.startsWith('/chat/video') || pathname.startsWith('/chat/text');

  return (
    <div
      className={
        isChatWorkspace
          ? 'min-h-screen lg:h-screen lg:overflow-hidden bg-transparent text-ink flex flex-col relative'
          : 'min-h-screen bg-transparent text-ink flex flex-col relative'
      }
    >
      <ScenicBackground />
      <Navbar />
      <TurnstileEntryGate>
        <MembershipTemplateShell>
          <main
            className={
              isChatWorkspace
                ? 'flex-1 min-h-0 w-full flex flex-col pt-2 pb-1 relative z-10 lg:overflow-hidden'
                : 'page-content'
            }
            id="main-content"
          >
            <Outlet />
          </main>
          {!isChatWorkspace && <Footer />}
        </MembershipTemplateShell>
      </TurnstileEntryGate>
    </div>
  );
}
