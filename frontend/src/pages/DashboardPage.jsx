import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, FileText, FolderKanban, PlusCircle, Sparkles } from 'lucide-react';
import { apiRequest } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { useI18n } from '../context/I18nContext';

export function DashboardPage() {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest('/dashboard')
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-24 rounded-2xl bg-white border border-[#E1E8ED] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const c = data?.counts || {
    total_cases: 0,
    active_cases: 0,
    review_required_cases: 0,
    completed_cases: 0,
    uploaded_documents: 0,
  };

  const cards = [
    { label: t.dashboard.totalCases, value: c.total_cases, Icon: FolderKanban },
    { label: t.dashboard.activeCases, value: c.active_cases, Icon: Sparkles },
    { label: t.dashboard.reviewCases, value: c.review_required_cases, Icon: FileText },
    { label: t.dashboard.completedCases, value: c.completed_cases, Icon: CheckCircle2 },
    { label: t.dashboard.uploadedDocs, value: c.uploaded_documents, Icon: FileText },
  ];

  const getActionPrompt = (act) => {
    if (act.action_key === 'upload_missing_documents') {
      return { text: t.dashboard.uploadPrompt, cta: t.dashboard.uploadBtn };
    }
    if (act.action_key === 'review_extracted_fields') {
      return { text: t.dashboard.reviewPrompt, cta: t.dashboard.reviewBtn };
    }
    return {
      text: t.dashboard.actions[act.action_key] || act.action_key,
      cta: t.dashboard.openCase,
    };
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#10263A]">{t.nav.dashboard}</h1>
          <p className="text-sm text-[#64748B] mt-0.5">{t.dashboard.subtitle}</p>
        </div>
        <Link
          to="/cases/create"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold"
        >
          <PlusCircle className="w-4 h-4" />
          <span>{t.dashboard.newCase}</span>
        </Link>
      </div>

      {/* Summary Counts */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {cards.map(({ label, value, Icon }) => (
          <div key={label} className="bg-white rounded-2xl border border-[#E1E8ED] p-4 shadow-sm">
            <div className="flex items-center justify-between text-[#64748B] text-xs font-medium">
              <span>{label}</span>
              <Icon className="w-4 h-4 text-[#087F83]" />
            </div>
            <div className="text-2xl font-bold text-[#10263A] mt-2">{value}</div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Recent Cases */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E1E8ED] p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#10263A]">{t.dashboard.recentCases}</h2>
            <Link to="/cases" className="text-sm font-semibold text-[#087F83] hover:underline">
              View All
            </Link>
          </div>
          {data?.recent_cases?.length === 0 ? (
            <div className="p-8 text-center rounded-xl bg-[#F7F9FB] text-[#64748B] space-y-3">
              <p className="font-semibold text-[#10263A]">{t.dashboard.noCases}</p>
              <p className="text-xs max-w-sm mx-auto">{t.dashboard.noCasesDesc}</p>
              <Link
                to="/cases/create"
                className="inline-flex px-4 py-2 rounded-lg bg-[#087F83] text-white text-sm font-semibold"
              >
                {t.dashboard.newCase}
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-[#E1E8ED]">
              {data.recent_cases.map((item) => (
                <div key={item.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-[#10263A]">{item.title}</div>
                    <div className="text-xs text-[#64748B] mt-0.5">
                      {item.destination_country || 'Country N/A'} • {item.job_position || 'Position N/A'} • Updated{' '}
                      {new Date(item.updated_at).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={item.status} />
                    <Link
                      to={`/cases/${item.id}`}
                      className="px-3 py-1.5 rounded-lg bg-[#EAF7F4] text-[#086467] text-xs font-semibold hover:bg-[#087F83] hover:text-white transition-colors"
                    >
                      {t.dashboard.openCase}
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Continue Where You Stopped */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E1E8ED] p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-[#10263A]">{t.dashboard.continueTitle}</h2>
          {data?.recommended_actions?.length === 0 ? (
            <div className="p-6 rounded-xl bg-[#F7F9FB] text-sm text-[#64748B]">
              {t.dashboard.noCasesDesc}
            </div>
          ) : (
            <div className="space-y-3">
              {data.recommended_actions.map((act, idx) => {
                const prompt = getActionPrompt(act);
                return (
                  <Link
                    key={idx}
                    to={act.target_path}
                    className="block p-4 rounded-xl bg-[#F7F9FB] hover:bg-[#EAF7F4]/60 border border-[#E1E8ED] transition-colors space-y-2"
                  >
                    <div className="text-xs font-semibold text-[#087F83]">{act.case_title}</div>
                    <div className="text-sm font-medium text-[#10263A]">{prompt.text}</div>
                    <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#10263A]">
                      <span>{prompt.cta}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#087F83]" />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
