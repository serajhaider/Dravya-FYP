import React from 'react';
import { Link } from 'react-router-dom';
import { FolderKanban, PlusCircle, Search, User } from 'lucide-react';
import nepalHero from '../../assets/nepal-hero.svg';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';

export function DashboardWelcome() {
  const { user } = useAuth();
  const { t } = useI18n();

  return (
    <section className="relative overflow-hidden rounded-2xl bg-[#0B1D2E] text-white shadow-sm border border-[#E1E8ED]">
      <img
        src={nepalHero}
        alt="Himalayan peaks and Swayambhunath landscape"
        className="absolute inset-0 w-full h-full object-cover object-center opacity-50 select-none pointer-events-none"
      />
      <div
        className="absolute inset-0 bg-gradient-to-r from-[#0B1D2E]/92 via-[#10263A]/85 to-[#087F83]/80"
        aria-hidden="true"
      />

      <div className="relative p-6 sm:p-8 lg:p-10 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {user?.avatar_url ? (
              <img
                src={user.avatar_url}
                alt={user.full_name}
                className="w-12 h-12 rounded-full object-cover border-2 border-white/40 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-white/15 border border-white/30 flex items-center justify-center text-white shrink-0">
                <User className="w-6 h-6" />
              </div>
            )}
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {t.dashboard.welcome}, {user?.full_name}!
              </h1>
              <p className="text-sm sm:text-base text-slate-200 mt-1 max-w-2xl leading-relaxed">
                {t.dashboard.welcomeSub}
              </p>
            </div>
          </div>

          <Link
            to="/settings"
            className="self-start sm:self-center px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            {t.nav.profile}
          </Link>
        </div>

        <div className="flex flex-wrap gap-3 pt-1">
          <Link
            to="/cases/create"
            className="btn-interactive inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#087F83] hover:bg-[#099196] text-white text-sm font-bold shadow-lg shadow-black/20"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{t.dashboard.newCase}</span>
          </Link>
          <Link
            to="/cases"
            className="btn-interactive inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-white text-sm font-semibold backdrop-blur-sm"
          >
            <FolderKanban className="w-4 h-4 text-[#5CE1E6]" />
            <span>{t.dashboard.myCasesBtn}</span>
          </Link>
          <Link
            to="/references"
            className="btn-interactive inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-white text-sm font-semibold backdrop-blur-sm"
          >
            <Search className="w-4 h-4 text-[#5CE1E6]" />
            <span>{t.dashboard.searchDofeBtn}</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
