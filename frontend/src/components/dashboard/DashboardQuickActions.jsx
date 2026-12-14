import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bot, FileCheck2, FolderKanban, Search } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';

const ACTION_ICONS = {
  verify: FileCheck2,
  dofe: Search,
  cases: FolderKanban,
  ai: Bot,
};

export function DashboardQuickActions() {
  const { t } = useI18n();
  const actions = t.dashboard.quickActions || [];

  return (
    <section className="space-y-4">
      <h2 className="text-lg font-bold text-[#10263A]">{t.dashboard.quickActionsTitle}</h2>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {actions.map((item) => {
          const Icon = ACTION_ICONS[item.key] || FileCheck2;
          const isPrimary = item.key === 'verify';
          return (
            <Link
              key={item.key}
              to={item.to}
              className={`card-interactive rounded-2xl border p-5 flex flex-col justify-between gap-4 ${
                isPrimary
                  ? 'bg-[#EAF7F4]/60 border-[#087F83]/35'
                  : 'bg-white border-[#E1E8ED]'
              }`}
            >
              <div className="space-y-2.5">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    isPrimary ? 'bg-[#087F83] text-white' : 'bg-[#F7F9FB] text-[#087F83]'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-[#10263A]">{item.title}</h3>
                <p className="text-xs text-[#64748B] leading-relaxed">{item.desc}</p>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#087F83]">
                <span>{item.cta}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
