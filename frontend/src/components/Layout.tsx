import { Outlet } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Footer } from './Footer';

export function Layout() {
  return (
    <div className="page-container bg-studio-canvas">
      <Navbar />
      <main className="page-content" id="main-content">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
