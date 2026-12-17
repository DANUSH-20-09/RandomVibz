import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { ScenicMeadowBackground } from './ui';

export function Layout() {
  const { pathname } = useLocation();
  const isChatWorkspace = pathname.startsWith('/chat/video') || pathname.startsWith('/chat/text');
  const isScenicLanding = pathname === '/' || pathname === '/match';

  return (
    <div
      className={
        isChatWorkspace
          ? 'min-h-screen lg:h-screen lg:overflow-hidden bg-cement text-ink flex flex-col relative'
          : isScenicLanding
            ? 'min-h-screen bg-transparent text-ink flex flex-col relative'
            : 'page-container bg-studio-canvas'
      }
    >
      {isScenicLanding && <ScenicMeadowBackground />}
      <Navbar />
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
    </div>
  );
}
