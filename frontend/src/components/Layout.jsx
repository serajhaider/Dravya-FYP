import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Menu, PlusCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { LanguageSwitcher } from './layout/LanguageSwitcher';
import { BrandLogo, SiteHeader } from './layout/SiteHeader';
import { SiteFooter } from './layout/SiteFooter';
import { WorkerSidebar } from './layout/WorkerSidebar';

export { BrandLogo, LanguageSwitcher };

export function PublicLayout() {
  const { pathname } = useLocation();
  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FB]">
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <div key={pathname} className="animate-page-enter">
          <Outlet />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

export function AppLayout({ adminMode = false }) {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const main = useRef(null);
  const menu = useRef(null);
  const isChat = pathname === '/ai';

  useLayoutEffect(() => {
    main.current.scrollTop = 0;
    setSidebarOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const desktop = window.matchMedia('(min-width: 64rem)');
    const close = () => setSidebarOpen(false);
    const escape = (event) => { if (event.key === 'Escape') close(); };
    document.querySelector('#workspace-sidebar button')?.focus();
    desktop.addEventListener('change', close);
    document.addEventListener('keydown', escape);
    return () => {
      desktop.removeEventListener('change', close);
      document.removeEventListener('keydown', escape);
      menu.current?.focus();
    };
  }, [sidebarOpen]);

  return (
    <div className="workspace flex min-h-0 min-w-0 overflow-hidden bg-[#F7F9FB]">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <WorkerSidebar
        adminMode={adminMode}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div inert={sidebarOpen} className="flex-1 flex flex-col min-h-0 min-w-0">
        <header className="no-print min-h-16 shrink-0 py-2 bg-white border-b border-[#E1E8ED] px-4 sm:px-6 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              className="lg:hidden p-2 rounded-lg text-[#10263A] hover:bg-[#F7F9FB]"
              onClick={() => setSidebarOpen(true)}
              ref={menu}
              aria-expanded={sidebarOpen}
              aria-controls="workspace-sidebar"
              aria-label={lang === 'ne' ? 'मेनु खोल्नुहोस्' : 'Open menu'}
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-medium text-[#64748B] hidden sm:inline truncate">
              {t.dashboard.welcome}, <strong className="text-[#10263A]">{user?.full_name}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <LanguageSwitcher />
            {!adminMode && (
              <Link
                to="/cases/create"
                className="btn-interactive inline-flex items-center gap-1.5 px-2 sm:px-3.5 py-2 rounded-lg bg-[#087F83] hover:bg-[#086467] text-white text-xs sm:text-sm font-semibold"
              >
                <PlusCircle className="w-4 h-4 shrink-0" />
                <span>{t.dashboard.newCase}</span>
              </Link>
            )}
          </div>
        </header>

        <main ref={main} id="main-content" className={`flex-1 min-h-0 min-w-0 overflow-x-hidden ${isChat ? 'overflow-hidden' : 'overflow-y-auto'}`}>
          <div key={pathname} className={`animate-page-enter max-w-7xl mx-auto w-full p-4 sm:p-6 lg:p-8 ${isChat ? 'h-full' : ''}`}>
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
