import { Link } from 'react-router-dom';
import { ShieldCheck, Globe } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

export function Footer() {
  const currentYear = new Date().getFullYear();

  const sections = [
    {
      title: 'Platform',
      links: [
        { label: 'Select Chat Mode', to: '/match' },
        { label: 'Membership', to: '/membership' },
        { label: 'About RandomVibz', to: '/about' },
        { label: 'Help & FAQ', to: '/help' },
      ],
    },
    {
      title: 'Community & Trust',
      links: [
        { label: 'Community Guidelines', to: '/guidelines' },
        { label: 'Trust & Reporting', to: '/safety' },
      ],
    },
    {
      title: 'Legal',
      links: [
        { label: 'Privacy Policy', to: '/privacy' },
        { label: 'Terms of Service', to: '/terms' },
        { label: 'Refund Policy', to: '/refund-policy' },
      ],
    },
  ];

  return (
    <footer className="relative z-10 mt-16 border-t border-white/80 dark:border-white/15 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl shadow-[0_-10px_40px_rgba(20,30,40,0.08)] dark:shadow-[0_-10px_40px_rgba(2,6,23,0.45)] transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5 space-y-4">
            <BrandLogo />
            <p className="text-sm text-[#3e4248] dark:text-[#cbd5e1] max-w-sm leading-relaxed">
              Global one-to-one video conversations and real-time text chat designed around privacy, instant matching, and mutual respect.
            </p>
            <div className="flex flex-wrap items-center gap-3 text-xs text-ink">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/90 dark:bg-slate-800/85 border border-white/90 dark:border-white/15 shadow-glass-sm">
                <ShieldCheck className="w-3.5 h-3.5 text-accent-600 dark:text-accent-400" aria-hidden="true" />
                18+ Verified Community
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/90 dark:bg-slate-800/85 border border-white/90 dark:border-white/15 shadow-glass-sm">
                <Globe className="w-3.5 h-3.5 text-accent-600 dark:text-accent-400" aria-hidden="true" />
                randomvibz.com
              </span>
            </div>
          </div>

          <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8">
            {sections.map((section) => (
              <div key={section.title}>
                <h3 className="font-display font-semibold text-sm text-[#151515] dark:text-[#f8fafc] mb-3.5">{section.title}</h3>
                <ul className="space-y-2.5">
                  {section.links.map((item) => (
                    <li key={item.to}>
                      <Link
                        to={item.to}
                        className="text-sm font-medium text-[#3b3f45] dark:text-[#cbd5e1] hover:text-accent-600 dark:hover:text-accent-300 transition-colors"
                      >
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-white/75 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#3b3f45] dark:text-[#94a3b8]">
          <p>© {currentYear} RandomVibz. All rights reserved.</p>
          <p>No screen sharing, no file sharing, and zero conversation recording.</p>
        </div>
      </div>
    </footer>
  );
}
