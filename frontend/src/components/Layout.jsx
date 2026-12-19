import React, { useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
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
  const { t } = useI18n();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  const handleLogout = async () => {
    setLogoutError('');
    try {
      await logout();
      navigate('/');
    } catch {
      setLogoutError(t.auth?.logoutFailed || 'Could not safely sign out. Check your connection and try again.');
    }
  };

  return (
    <div className="min-h-screen flex bg-[#F7F9FB]">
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
        onLogout={handleLogout}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print h-16 bg-white border-b border-[#E1E8ED] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="lg:hidden p-2 rounded-lg text-[#10263A] hover:bg-[#F7F9FB]"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-medium text-[#64748B] hidden sm:inline">
              {t.dashboard.welcome}, <strong className="text-[#10263A]">{user?.full_name}</strong>
            </span>
          </div>
          <div className="flex items-center gap-3">
            <LanguageSwitcher />
            {!adminMode && (
              <Link
                to="/cases/create"
                className="btn-interactive inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold"
              >
                <PlusCircle className="w-4 h-4" />
                <span>{t.dashboard.newCase}</span>
              </Link>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {logoutError && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{logoutError}</p>}
          <div key={pathname} className="animate-page-enter">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
