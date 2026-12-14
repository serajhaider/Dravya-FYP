import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, FileWarning, FolderKanban } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';

export function VerificationProgress({ counts, recommendedActions }) {
  const { t } = useI18n();
  const c = counts || {
    total_cases: 0,
    active_cases: 0,
    review_required_cases: 0,
    completed_cases: 0,
  };

  const stats = [
    { label: t.dashboard.totalCases, value: c.total_cases, Icon: FolderKanban, tone: 'text-[#10263A]' },
    { label: t.dashboard.activeCases, value: c.active_cases, Icon: Clock, tone: 'text-[#087F83]' },
    { label: t.dashboard.reviewCases, value: c.review_required_cases, Icon: FileWarning, tone: 'text-[#B76A18]' },
    { label: t.dashboard.completedCases, value: c.completed_cases, Icon: CheckCircle2, tone: 'text-[#23836B]' },
  ];

  const completionPct =
    c.total_cases > 0 ? Math.round((c.completed_cases / c.total_cases) * 100) : 0;
  const nextAction = recommendedActions?.[0];

  const getActionText = (act) => {
    if (!act) return null;
    if (act.action_key === 'upload_missing_documents') return t.dashboard.uploadPrompt;
    if (act.action_key === 'review_extracted_fields') return t.dashboard.reviewPrompt;
    return t.dashboard.actions[act.action_key] || act.action_key;
  };

  return (
    <section className="bg-white rounded-2xl border border-[#E1E8ED] p-6 shadow-sm space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-[#10263A]">{t.dashboard.progressTitle}</h2>
        <span className="text-xs font-semibold text-[#64748B]">{completionPct}%</span>
      </div>

      <div className="w-full h-2 rounded-full bg-[#F1F5F9] overflow-hidden">
        <div
          className="h-full bg-[#087F83] rounded-full transition-all duration-500"
          style={{ width: `${completionPct}%` }}
        />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {stats.map(({ label, value, Icon, tone }) => (
          <div key={label} className="rounded-xl bg-[#F7F9FB] border border-[#E1E8ED] p-3.5">
            <div className="flex items-center justify-between text-xs text-[#64748B]">
              <span>{label}</span>
              <Icon className={`w-4 h-4 ${tone}`} />
            </div>
            <div className={`text-2xl font-bold mt-1.5 ${tone}`}>{value}</div>
          </div>
        ))}
      </div>

      {nextAction && (
        <Link
          to={nextAction.target_path}
          className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#EAF7F4]/70 border border-[#087F83]/25 hover:bg-[#EAF7F4] transition-colors"
        >
          <div>
            <div className="text-xs font-bold text-[#087F83]">
              {t.dashboard.continueTitle} • {nextAction.case_title}
            </div>
            <div className="text-sm font-semibold text-[#10263A] mt-0.5">
              {getActionText(nextAction)}
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#087F83]">
            <span>{t.dashboard.continueReview}</span>
            <ArrowRight className="w-4 h-4" />
          </span>
        </Link>
      )}
    </section>
  );
}
