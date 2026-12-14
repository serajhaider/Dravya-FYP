import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { apiRequest } from '../api/client';
import { CaseSubNav } from '../components/CaseSubNav';
import { StatusBadge } from '../components/StatusBadge';
import { useI18n } from '../context/I18nContext';

export function CaseComparisonPage() {
  const { caseId } = useParams();
  const { t } = useI18n();
  const [filter, setFilter] = useState('all');
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async (f = filter) => {
    const q = f !== 'all' ? `?outcome_filter=${f}` : '';
    const res = await apiRequest(`/cases/${caseId}/comparison${q}`);
    setData(res);
  };

  useEffect(() => {
    load(filter);
  }, [caseId, filter]);

  const handleRecalc = async () => {
    setBusy(true);
    try {
      await apiRequest(`/cases/${caseId}/comparison/recalculate`, { method: 'POST' });
      await load(filter);
    } finally {
      setBusy(false);
    }
  };

  const counts = data?.counts || { total: 0, matches: 0, differences: 0, missing: 0, needs_review: 0 };
  const filterTabs = [
    { key: 'all', label: `All (${counts.total})` },
    { key: 'matches', label: `Matches (${counts.matches})` },
    { key: 'differences', label: `Differences (${counts.differences})` },
    { key: 'missing', label: `Missing Information (${counts.missing})` },
    { key: 'needs_review', label: `Needs Review (${counts.needs_review})` },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#10263A]">Document Comparison</h1>
          <p className="text-sm text-[#64748B]">
            Deterministic side-by-side comparison across Offer Letter, Employment Contract, and linked DOFE reference.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleRecalc}
            disabled={busy}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#E1E8ED] bg-white text-sm font-semibold text-[#10263A] hover:bg-[#F7F9FB]"
          >
            <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
            <span>Recalculate</span>
          </button>
          <Link
            to={`/cases/${caseId}/findings`}
            className="px-4 py-2 rounded-xl bg-[#087F83] text-white text-sm font-semibold"
          >
            View Findings →
          </Link>
        </div>
      </div>

      <CaseSubNav caseId={caseId} />

      <div className="flex flex-wrap gap-2">
        {filterTabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
              filter === tab.key
                ? 'bg-[#10263A] text-white'
                : 'bg-white border border-[#E1E8ED] text-[#64748B] hover:text-[#10263A]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {!data?.items?.length ? (
        <div className="bg-white rounded-2xl border border-[#E1E8ED] p-8 text-center text-[#64748B]">
          No comparison rows match this filter yet. Upload documents and click Recalculate.
        </div>
      ) : (
        <>
          {/* Desktop Comparison Table */}
          <div className="hidden md:block bg-white rounded-2xl border border-[#E1E8ED] shadow-sm overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F7F9FB] border-b border-[#E1E8ED] text-xs font-semibold uppercase text-[#64748B]">
                  <th className="py-3.5 px-4">Employment Condition</th>
                  <th className="py-3.5 px-4">Offer Letter</th>
                  <th className="py-3.5 px-4">Contract</th>
                  {data.dofe_reference && <th className="py-3.5 px-4">DOFE Reference</th>}
                  <th className="py-3.5 px-4">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E1E8ED] text-sm">
                {data.items.map((row, idx) => (
                  <tr
                    key={row.id}
                    style={{ animationDelay: `${idx * 45}ms` }}
                    className="animate-hero-rise hover:bg-[#F7F9FB]/60"
                  >
                    <td className="py-3.5 px-4 font-semibold text-[#10263A]">
                      {t.fields[row.compared_field] || row.compared_field}
                      {row.calculation_details?.difference !== undefined && row.outcome === 'difference' && (
                        <div className="text-xs text-[#C44848] font-medium mt-0.5">
                          Difference: {row.calculation_details.difference}{' '}
                          {row.calculation_details.currency || ''}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-[#182532]">
                      {row.offer_value || <span className="text-[#64748B] italic">Missing</span>}
                    </td>
                    <td className="py-3.5 px-4 text-[#182532]">
                      {row.contract_value || <span className="text-[#64748B] italic">Missing</span>}
                    </td>
                    {data.dofe_reference && (
                      <td className="py-3.5 px-4 text-[#086467]">
                        {row.reference_value || <span className="text-[#64748B] italic">—</span>}
                      </td>
                    )}
                    <td className="py-3.5 px-4">
                      <StatusBadge status={row.outcome} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Comparison Cards */}
          <div className="md:hidden space-y-3">
            {data.items.map((row) => (
              <div key={row.id} className="bg-white rounded-2xl border border-[#E1E8ED] p-4 space-y-3 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-[#10263A]">
                    {t.fields[row.compared_field] || row.compared_field}
                  </div>
                  <StatusBadge status={row.outcome} />
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-[#F7F9FB]">
                    <div className="text-[#64748B]">Offer Letter</div>
                    <div className="font-medium text-[#182532] mt-0.5">{row.offer_value || 'Missing'}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#F7F9FB]">
                    <div className="text-[#64748B]">Contract</div>
                    <div className="font-medium text-[#182532] mt-0.5">{row.contract_value || 'Missing'}</div>
                  </div>
                </div>
                {data.dofe_reference && (
                  <div className="p-2.5 rounded-lg bg-[#EAF7F4] text-xs">
                    <div className="text-[#086467]">DOFE Reference</div>
                    <div className="font-medium text-[#10263A] mt-0.5">{row.reference_value || '—'}</div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
