import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { ScenicBackground } from './ui';
import { MembershipTemplateShell } from './MembershipTemplateShell';
import { TurnstileEntryGate } from './TurnstileEntryGate';

export function Layout() {
  const { pathname } = useLocation();
  const isVideoWorkspace = pathname.startsWith('/chat/video');
  const isChatWorkspace = isVideoWorkspace || pathname.startsWith('/chat/text');

  return (
    <div
      className={
        isVideoWorkspace
          ? 'h-[100dvh] overflow-hidden md:h-screen bg-transparent text-ink flex flex-col relative'
          : isChatWorkspace
            ? 'min-h-screen lg:h-screen lg:overflow-hidden bg-transparent text-ink flex flex-col relative'
            : 'min-h-screen bg-transparent text-ink flex flex-col relative'
      }
    >
      <ScenicBackground />
      <div className={isVideoWorkspace ? 'hidden md:block shrink-0' : 'shrink-0'}>
        <Navbar />
      </div>
      <TurnstileEntryGate>
        <MembershipTemplateShell>
          <main
            className={
              isVideoWorkspace
                ? 'flex-1 min-h-0 w-full flex flex-col pt-0 md:pt-2 pb-0 md:pb-1 relative z-10 overflow-hidden'
                : isChatWorkspace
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
