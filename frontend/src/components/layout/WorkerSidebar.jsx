import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  Bot,
  CheckSquare,
  FileText,
  FolderKanban,
  Globe,
  LayoutDashboard,
  PlusCircle,
  Receipt,
  Search,
  Settings,
  ShieldCheck,
  UserCog,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';

export function WorkerSidebar({ adminMode = false, open = false, onClose }) {
  const { t, lang } = useI18n();
  const { user } = useAuth();

  const workerLinks = [
    { to: '/dashboard', label: t.nav.dashboard, Icon: LayoutDashboard, exact: true },
    { to: '/cases/create', label: t.nav.newVerification, Icon: PlusCircle },
    { to: '/cases', label: t.nav.myCases, Icon: FolderKanban, exact: true },
    { to: '/documents', label: t.nav.myDocuments, Icon: FileText },
    { to: '/references', label: t.nav.dofeReferences, Icon: Search },
    { to: '/payments', label: t.nav.payments, Icon: Receipt },
    { to: '/checklists', label: t.nav.checklists, Icon: CheckSquare },
    { to: '/ai', label: t.nav.askAi, Icon: Bot },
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

  return (
    <aside
      id="workspace-sidebar"
      className={`no-print fixed lg:static inset-y-0 left-0 z-50 w-64 min-h-0 shrink-0 bg-[#10263A] text-slate-100 flex flex-col transition-transform duration-200 ${
        open ? 'translate-x-0' : 'invisible lg:visible -translate-x-full lg:translate-x-0'
      }`}
    >
      <div className="h-16 shrink-0 px-5 flex items-center justify-between border-b border-slate-700/60">
        <Link to="/" className="flex items-center gap-2.5 font-bold text-white text-lg">
          <span className="w-8 h-8 rounded-lg bg-[#087F83] flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </span>
          <span>{t.brand}</span>
        </Link>
        <button
          type="button"
          className="lg:hidden text-slate-300"
          onClick={onClose}
          aria-label={lang === 'ne' ? 'मेनु बन्द गर्नुहोस्' : 'Close sidebar'}
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 min-h-0 p-3 space-y-1 overflow-y-auto" aria-label={lang === 'ne' ? 'कार्यस्थलको मेनु' : 'Workspace navigation'}>
        {links.map(({ to, label, Icon, exact }) => (
          <NavLink
            key={to}
            to={to}
            end={exact}
            onClick={onClose}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-[#087F83] text-white shadow-sm'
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
              onClick={onClose}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider text-[#EAF7F4] hover:bg-white/10"
            >
              <UserCog className="w-4 h-4" />
              <span>{adminMode ? 'Switch to Worker View' : 'Open Admin Console'}</span>
            </Link>
          </div>
        )}
      </nav>
    </aside>
  );
}
