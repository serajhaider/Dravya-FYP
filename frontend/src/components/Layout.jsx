import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bot,
  CheckSquare,
  FileText,
  FolderKanban,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  Receipt,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  UserCog,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { LanguageSwitcher } from './layout/LanguageSwitcher';
import { BrandLogo, SiteHeader } from './layout/SiteHeader';
import { SiteFooter } from './layout/SiteFooter';

export { BrandLogo, LanguageSwitcher };

export function PublicLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FB]">
      <SiteHeader />
      <main className="flex-1">
        <Outlet />
      </main>
      <SiteFooter />
    </div>
  );
}

export function AppLayout({ adminMode = false }) {
  const { t, lang } = useI18n();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const workerLinks = [
    { to: '/dashboard', label: t.nav.dashboard, Icon: LayoutDashboard },
    { to: '/cases', label: t.nav.myCases, Icon: FolderKanban },
    { to: '/cases/create', label: t.nav.newVerification, Icon: PlusCircle },
    { to: '/documents', label: t.nav.myDocuments, Icon: FileText },
    { to: '/references', label: t.nav.dofeReferences, Icon: Search },
    { to: '/payments', label: t.nav.payments, Icon: Receipt },
    { to: '/checklists', label: t.nav.checklists, Icon: CheckSquare },
    { to: '/ai', label: t.nav.askAi, Icon: Bot },
    { to: '/reports', label: t.nav.reports, Icon: Sparkles },
    { to: '/settings', label: t.nav.settings, Icon: Settings },
  ];

  const adminLinks = [
    { to: '/admin', label: lang === 'ne' ? 'प्रशासक सारांश' : 'Admin Overview', Icon: UserCog, exact: true },
    { to: '/admin/dofe-collection', label: lang === 'ne' ? 'DOFE अनुगमन' : 'DOFE Monitoring', Icon: Globe },
    { to: '/admin/sources', label: lang === 'ne' ? 'सन्दर्भ स्रोतहरू' : 'Reference Sources', Icon: Search },
    { to: '/admin/users', label: lang === 'ne' ? 'प्रयोगकर्ताहरू' : 'Users', Icon: UserCog },
    { to: '/admin/feedback', label: lang === 'ne' ? 'प्रतिक्रिया' : 'Feedback', Icon: FileText },
    { to: '/admin/audit-logs', label: lang === 'ne' ? 'अडिट लग' : 'Audit Logs', Icon: ShieldCheck },
    { to: '/settings', label: t.nav.settings, Icon: Settings },
  ];

  const links = adminMode ? adminLinks : workerLinks;

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen flex bg-[#F7F9FB]">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`no-print fixed lg:static inset-y-0 left-0 z-50 w-64 bg-[#10263A] text-slate-100 flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-700/60">
          <Link to="/" className="flex items-center gap-2.5 font-bold text-white text-lg">
            <span className="w-8 h-8 rounded-lg bg-[#087F83] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <span>{t.brand}</span>
          </Link>
          <button
            type="button"
            className="lg:hidden text-slate-300"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Workspace navigation">
          {links.map(({ to, label, Icon, exact }) => (
            <NavLink
              key={to}
              to={to}
              end={exact}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#087F83] text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}

          {user?.role === 'admin' && (
            <div className="pt-4 mt-4 border-t border-slate-700/60">
              <Link
                to={adminMode ? '/dashboard' : '/admin'}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider text-[#EAF7F4] hover:bg-white/10"
              >
                <UserCog className="w-4 h-4" />
                <span>{adminMode ? 'Switch to Worker View' : 'Open Admin Console'}</span>
              </Link>
            </div>
          )}
        </nav>

        <div className="p-4 border-t border-slate-700/60">
          <div className="text-xs text-slate-300 truncate mb-2">{user?.full_name}</div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.nav.logout}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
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
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold transition-colors"
              >
                <PlusCircle className="w-4 h-4" />
                <span>{t.dashboard.newCase}</span>
              </Link>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
