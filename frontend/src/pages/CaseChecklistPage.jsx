import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckSquare, Square } from 'lucide-react';
import { apiRequest } from '../api/client';
import { CaseSubNav } from '../components/CaseSubNav';
import { useI18n } from '../context/I18nContext';

export function CaseChecklistPage() {
  const { caseId } = useParams();
  const { t } = useI18n();
  const [data, setData] = useState(null);

  const load = async () => {
    const res = await apiRequest(`/cases/${caseId}/checklist`);
    setData(res);
  };

  useEffect(() => {
    load();
  }, [caseId]);

  const toggle = async (item) => {
    await apiRequest(`/cases/${caseId}/checklist/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_checked: !item.is_checked }),
    });
    load();
  };

  if (!data) return <div className="text-[#64748B]">Loading checklist...</div>;

  const pct = data.total ? Math.round((data.checked / data.total) * 100) : 0;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#10263A]">Verification Checklist</h1>
      <CaseSubNav caseId={caseId} />

      <div className="bg-white rounded-2xl border border-[#E1E8ED] p-6 space-y-4 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="font-bold text-[#10263A]">
            {data.checked} of {data.total} reviewed
          </span>
          <span className="text-sm font-semibold text-[#087F83]">{pct}%</span>
        </div>
        <div className="w-full h-2.5 rounded-full bg-[#F7F9FB] overflow-hidden">
          <div className="h-full bg-[#087F83] transition-all" style={{ width: `${pct}%` }} />
        </div>
        <p className="text-xs text-[#64748B]">
          Note: Completing this checklist helps track your personal review and does not represent official government approval or legal safety.
        </p>

        <div className="divide-y divide-[#E1E8ED] pt-2">
          {data.items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => toggle(item)}
              className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:bg-[#F7F9FB]/60 px-2 rounded-lg transition-colors"
            >
              <div className="flex items-center gap-3">
                {item.is_checked ? (
                  <CheckSquare className="w-5 h-5 text-[#23836B] shrink-0" />
                ) : (
                  <Square className="w-5 h-5 text-[#64748B] shrink-0" />
                )}
                <span className={`text-sm font-medium ${item.is_checked ? 'text-[#23836B] line-through' : 'text-[#10263A]'}`}>
                  {t.checklistItems[item.checklist_key] || item.checklist_key}
                </span>
              </div>
              {item.reviewed_at && (
                <span className="text-xs text-[#64748B]">
                  {new Date(item.reviewed_at).toLocaleDateString()}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
