import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useState, useEffect, useRef } from 'react';

export function Navbar() {
  const location = useLocation();
  const { isAuthenticated, user, logout } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const navbarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const navLinks = [
    { path: '/explore', label: 'Explore' },
    { path: '/safety', label: 'Safety' },
    { path: '/help', label: 'Help' },
    { path: '/about', label: 'About' },
  ];

  const authLinks = isAuthenticated
    ? [
        { path: '/dashboard', label: 'Dashboard' },
        { path: '/chat/text', label: 'Text Chat' },
        { path: '/chat/video', label: 'Video Chat' },
        { path: '/profile', label: 'Profile' },
        { path: '/settings', label: 'Settings' },
      ]
    : [
        { path: '/login', label: 'Login' },
        { path: '/signup', label: 'Sign Up', primary: true },
      ];

  const handleLogout = async () => {
    await logout();
  };

  return (
    <nav
      ref={navbarRef}
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        isScrolled ? 'bg-dark-500/90 backdrop-blur-md border-b border-dark-300' : 'bg-transparent'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2 text-neon-purple font-display font-bold text-xl hover:opacity-80 transition-opacity" aria-label="Random Vibz Home">
            <svg className="w-8 h-8" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <circle cx="16" cy="16" r="14" stroke="url(#neonGradient)" strokeWidth="2"/>
              <path d="M10 16c0-3.314 2.686-6 6-6s6 2.686 6 6-2.686 6-6 6" stroke="url(#neonGradient)" strokeWidth="2" strokeLinecap="round"/>
              <defs>
                <linearGradient id="neonGradient" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#bb86fc"/>
                  <stop offset="100%" stopColor="#ff6ec7"/>
                </linearGradient>
              </defs>
            </svg>
            <span className="hidden sm:block bg-gradient-to-r from-primary-400 to-pink-400 bg-clip-text text-transparent">Random Vibz</span>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-1">
            {navLinks.map((link) => (
              <Link
                key={link.path}
                to={link.path}
                className={`px-4 py-2 rounded-xl text-sm font-medium transition-all duration-200 ${
                  location.pathname === link.path
                    ? 'bg-primary-500/20 text-primary-400'
                    : 'text-dark-100 hover:text-white hover:bg-white/5'
                }`}
              >
                {link.label}
              </Link>
            ))}

            {isAuthenticated && (
              <>
                <Link
                  to="/chat/text"
                  className="px-4 py-2 rounded-xl text-sm font-medium bg-gradient-to-r from-primary-600 to-primary-500 text-white shadow-neon-purple hover:shadow-neon-pink hover:scale-[1.02] transition-all duration-200"
                >
                  Text Chat
                </Link>
                <Link
                  to="/chat/video"
                  className="px-4 py-2 rounded-xl text-sm font-medium bg-gradient-to-r from-pink-600 to-pink-500 text-white shadow-neon-pink hover:shadow-neon-purple hover:scale-[1.02] transition-all duration-200"
                >
                  Video Chat
                </Link>
              </>
            )}

            <div className="flex items-center gap-2 ml-2">
              {authLinks.map((link) => (
                <Link
                  key={link.path}
                  to={link.path}
                  className={`px-4 py-2 rounded-xl text-sm font-medium transition-all duration-200 ${
                    link.primary
                      ? 'bg-gradient-to-r from-primary-600 to-primary-500 text-white shadow-neon-purple hover:shadow-neon-pink'
                      : 'text-dark-100 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {link.label}
                </Link>
              ))}

              {isAuthenticated && (
                <div className="relative group">
                  <button className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-dark-100 hover:text-white hover:bg-white/5 transition-all duration-200">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary-500 to-pink-500 flex items-center justify-center font-medium text-xs">
                      {user?.username?.[0]?.toUpperCase() || 'U'}
                    </div>
                    <span className="hidden lg:block">{user?.username}</span>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                  <div className="absolute right-0 mt-2 w-48 glass-strong rounded-xl py-2 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200">
                    <Link to="/profile" className="block px-4 py-2 text-sm hover:bg-white/5 transition-colors">Profile</Link>
                    <Link to="/settings" className="block px-4 py-2 text-sm hover:bg-white/5 transition-colors">Settings</Link>
                    <hr className="border-white/10 my-2" />
                    <button onClick={handleLogout} className="w-full text-left px-4 py-2 text-sm text-red-400 hover:bg-red-500/10 transition-colors">Logout</button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Mobile Menu Button */}
          <button
            className="md:hidden p-2 rounded-xl text-dark-100 hover:text-white hover:bg-white/5 transition-colors"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-expanded={isMobileMenuOpen}
            aria-label="Toggle menu"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              {isMobileMenuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>

        {/* Mobile Menu */}
        {isMobileMenuOpen && (
          <div className="md:hidden py-4 border-t border-dark-300 animate-slide-down">
            <div className="flex flex-col gap-2">
              {navLinks.map((link) => (
                <Link
                  key={link.path}
                  to={link.path}
                  className="px-4 py-3 rounded-xl text-base font-medium text-dark-100 hover:text-white hover:bg-white/5 transition-colors"
                  onClick={() => setIsMobileMenuOpen(false)}
                >
                  {link.label}
                </Link>
              ))}
              {isAuthenticated ? (
                <>
                  <Link to="/chat/text" onClick={() => setIsMobileMenuOpen(false)} className="px-4 py-3 rounded-xl text-base font-medium bg-gradient-to-r from-primary-600 to-primary-500 text-white text-center shadow-neon-purple">Text Chat</Link>
                  <Link to="/chat/video" onClick={() => setIsMobileMenuOpen(false)} className="px-4 py-3 rounded-xl text-base font-medium bg-gradient-to-r from-pink-600 to-pink-500 text-white text-center shadow-neon-pink">Video Chat</Link>
                  <Link to="/dashboard" onClick={() => setIsMobileMenuOpen(false)} className="px-4 py-3 rounded-xl text-base font-medium text-dark-100 hover:text-white hover:bg-white/5 transition-colors">Dashboard</Link>
                  <Link to="/profile" onClick={() => setIsMobileMenuOpen(false)} className="px-4 py-3 rounded-xl text-base font-medium text-dark-100 hover:text-white hover:bg-white/5 transition-colors">Profile</Link>
                  <Link to="/settings" onClick={() => setIsMobileMenuOpen(false)} className="px-4 py-3 rounded-xl text-base font-medium text-dark-100 hover:text-white hover:bg-white/5 transition-colors">Settings</Link>
                  <button onClick={handleLogout} className="px-4 py-3 rounded-xl text-base font-medium text-red-400 hover:bg-red-500/10 transition-colors text-left">Logout</button>
                </>
              ) : (
                <>
                  <Link to="/login" onClick={() => setIsMobileMenuOpen(false)} className="px-4 py-3 rounded-xl text-base font-medium text-dark-100 hover:text-white hover:bg-white/5 transition-colors text-center">Login</Link>
                  <Link to="/signup" onClick={() => setIsMobileMenuOpen(false)} className="px-4 py-3 rounded-xl text-base font-medium bg-gradient-to-r from-primary-600 to-primary-500 text-white text-center shadow-neon-purple">Sign Up</Link>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </nav>
  );
}