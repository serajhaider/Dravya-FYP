import React, { useEffect, useState } from 'react';
import { Info } from 'lucide-react';
import { fetchWorkerDashboard } from '../features/dashboard/DashboardService';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useI18n } from '../context/I18nContext';
import { DashboardWelcome } from '../components/dashboard/DashboardWelcome';
import { DashboardQuickActions } from '../components/dashboard/DashboardQuickActions';
import { VerificationProgress } from '../components/dashboard/VerificationProgress';
import { RecentVerificationCases } from '../components/dashboard/RecentVerificationCases';

export function WorkerDashboardPage() {
  const { t } = useI18n();
  useDocumentTitle('Dashboard');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchWorkerDashboard()
      .then(setData)
      .catch((err) => setError(err.message || 'Unable to load dashboard data.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-48 rounded-2xl bg-white border border-[#E1E8ED] animate-pulse" />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 rounded-2xl bg-white border border-[#E1E8ED] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <DashboardWelcome />

      {error && (
        <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#C44848]">
          {error}
        </div>
      )}

      <DashboardQuickActions />

      <VerificationProgress
        counts={data?.counts}
        recommendedActions={data?.recommended_actions}
      />

      <RecentVerificationCases cases={data?.recent_cases} />

      <div className="grid lg:grid-cols-12 gap-6">
        {/* What Should I Do Next? */}
        <section className="lg:col-span-8 bg-white rounded-2xl border border-[#E1E8ED] p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-[#10263A]">{t.dashboard.nextStepsTitle}</h2>
          <div className="grid sm:grid-cols-3 gap-4">
            {(t.dashboard.nextSteps || []).map((item) => (
              <div
                key={item.step}
                className="rounded-xl bg-[#F7F9FB] border border-[#E1E8ED] p-4 space-y-1.5"
              >
                <div className="text-xs font-bold uppercase tracking-wider text-[#087F83]">
                  {item.step}
                </div>
                <p className="text-sm text-[#182532] leading-relaxed">{item.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Important Information */}
        <section className="lg:col-span-4 bg-[#EAF7F4]/60 rounded-2xl border border-[#087F83]/20 p-6 space-y-2.5">
          <div className="inline-flex items-center gap-2 text-sm font-bold text-[#10263A]">
            <Info className="w-4 h-4 text-[#087F83]" />
            <span>{t.dashboard.importantTitle}</span>
          </div>
          <p className="text-xs text-[#475569] leading-relaxed">{t.dashboard.importantNote}</p>
        </section>
      </div>
    </div>
  );
}
