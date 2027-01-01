import { SourceNote } from '../components/LotReview';
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { apiRequest } from '../api/client';
import { CaseSubNav } from '../components/CaseSubNav';
import { StatusBadge } from '../components/StatusBadge';
import { useI18n } from '../context/I18nContext';

export function CaseComparisonPage() {
  const { caseId } = useParams();
  const { t, lang } = useI18n();
  const ne = lang === 'ne';
  const [filter, setFilter] = useState('all');
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async (f = filter, signal) => {
    const q = f !== 'all' ? `?outcome_filter=${f}` : '';
    const res = await apiRequest(`/cases/${caseId}/comparison${q}`, { signal });
    if (!signal?.aborted) setData(res);
  };

  useEffect(() => {
    const controller = new AbortController();
    load(filter, controller.signal).catch(() => {});
    return () => controller.abort();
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

  const offer = data?.sources?.includes('Offer');
  const contract = data?.sources?.includes('Contract');
  const linked = data?.sources?.includes('DOFE');
  const titles = [offer && (ne ? 'अफर पत्र' : 'Offer Letter'), contract && (ne ? 'करार' : 'Employment Contract'), linked && (ne ? 'DOFE सन्दर्भ' : 'DOFE Reference')].filter(Boolean);
  const counts = data?.counts || { total: 0, matches: 0, differences: 0, missing: 0, needs_review: 0 };
  const filterTabs = [
    { key: 'all', label: `${ne ? 'सबै' : 'All'} (${counts.total})` },
    { key: 'matches', label: `${ne ? 'मिलेका' : 'Matches'} (${counts.matches})` },
    { key: 'differences', label: `${ne ? 'फरक' : 'Differences'} (${counts.differences})` },
    { key: 'missing', label: `${ne ? 'अपुग विवरण' : 'Missing Information'} (${counts.missing})` },
    ...(counts.unavailable ? [{ key: 'unavailable', label: (ne ? 'सन्दर्भ अपुग' : 'Reference unavailable') + ' (' + counts.unavailable + ')' }] : []),
    { key: 'needs_review', label: `${ne ? 'समीक्षा आवश्यक' : 'Needs Review'} (${counts.needs_review})` },
  ];

  return (
    <div className="space-y-6 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#10263A]">{ne ? 'कागजात तुलना' : 'Document Comparison'}</h1>
          <p className="text-sm text-[#64748B]">
            {ne ? 'अफर, करार र उपलब्ध DOFE प्रमाण तुलना गर्नुहोस्।' : 'Compare available evidence. A match covers only the sources that state the term.'}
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
            <span>{ne ? 'फेरि तुलना' : 'Recalculate'}</span>
          </button>
          <Link
            to={`/cases/${caseId}/findings`}
            className="px-4 py-2 rounded-xl bg-[#087F83] text-white text-sm font-semibold"
          >
            {ne ? 'निष्कर्षहरू' : 'View Findings'} →
          </Link>
        </div>
      </div>

      <CaseSubNav caseId={caseId} />
      <SourceNote data={data} />
      {!!titles.length && <h2 className="text-lg font-bold">{titles.join(ne ? ' र ' : ' vs ')}</h2>}

      <div className="flex flex-wrap gap-2">
        {!counts.pending && filterTabs.map((tab) => (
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
          <Link to={'/cases/' + caseId + '/documents'} className="font-semibold text-teal">{ne ? 'कागजात हेर्नुहोस्' : 'View documents'}</Link>
        </div>
      ) : (
        <>
          {/* Desktop Comparison Table */}
          <div className="hidden md:block bg-white rounded-2xl border border-[#E1E8ED] shadow-sm overflow-x-auto">
            <table className="w-full min-w-[820px] table-fixed text-left border-collapse">
              <thead>
                <tr className="bg-[#F7F9FB] border-b border-[#E1E8ED] text-xs font-semibold uppercase text-[#64748B]">
                  <th className="py-3.5 px-4 w-[17%]">{ne ? 'रोजगार सर्त' : 'Condition'}</th>
                  {offer && <th className="py-3.5 px-4">{ne ? 'अफर पत्र' : 'Offer Letter'}</th>}
                  {contract && <th className="py-3.5 px-4">{ne ? 'करार' : 'Contract'}</th>}
                  {data.dofe_reference && <th className="py-3.5 px-4">{ne ? 'DOFE सन्दर्भ' : 'DOFE Reference'}</th>}
                  <th className="py-3.5 px-4 w-[31%]">{ne ? 'नतिजा' : 'Result'}</th>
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
                      {row.calculation_details?.difference > 0 && titles.length === 2 && row.outcome === 'difference' && (
                        <div className="text-xs text-[#C44848] font-medium mt-0.5">
                          {ne ? 'फरक' : 'Difference'} · {row.calculation_details.difference}{' '}
                          {row.calculation_details.currency || ''}
                        </div>
                      )}
                    </td>
                    {offer && <td className="py-3.5 px-4 text-[#182532]">
                      {row.offer_value || <span className="text-[#64748B] italic">{ne ? 'उपलब्ध छैन' : 'Unavailable'}</span>}
                    </td>}
                    {contract && <td className="py-3.5 px-4 text-[#182532]">
                      {row.contract_value || <span className="text-[#64748B] italic">{ne ? 'उपलब्ध छैन' : 'Unavailable'}</span>}
                    </td>}
                    {data.dofe_reference && (
                      <td className="py-3.5 px-4 text-[#086467]">
                        {row.reference_value || <span className="text-[#64748B] italic">—</span>}
                      </td>
                    )}
                    <td className="py-3.5 px-4">
                      <StatusBadge status={row.outcome} />
                      <TermEvidence row={row} />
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
                <TermEvidence row={row} />
                <div className={offer && contract ? "grid grid-cols-2 gap-2 text-xs" : "text-xs"}>
                  {offer && <div className="p-2.5 rounded-lg bg-[#F7F9FB]">
                    <div className="text-[#64748B]">{ne ? 'अफर पत्र' : 'Offer Letter'}</div>
                    <div className="font-medium text-[#182532] mt-0.5">{row.offer_value || (ne ? 'उपलब्ध छैन' : 'Unavailable')}</div>
                  </div>}
                  {contract && <div className="p-2.5 rounded-lg bg-[#F7F9FB]">
                    <div className="text-[#64748B]">{ne ? 'करार' : 'Contract'}</div>
                    <div className="font-medium text-[#182532] mt-0.5">{row.contract_value || (ne ? 'उपलब्ध छैन' : 'Unavailable')}</div>
                  </div>}
                </div>
                {data.dofe_reference && (
                  <div className="p-2.5 rounded-lg bg-[#EAF7F4] text-xs">
                    <div className="text-[#086467]">{ne ? 'DOFE सन्दर्भ' : 'DOFE Reference'}</div>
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

function TermEvidence({ row }) {
  const { lang, t } = useI18n();
  const ne = lang === 'ne';
  const pairLabel = pair => pair.replace('Offer', 'अफर').replace('Contract', 'करार');
  const { evidence, pairs, reason } = row.calculation_details || {};
  if (!evidence) return null;
  return <div className="mt-1 space-y-1 text-xs leading-relaxed text-slate-600">
    {row.calculation_details.prior_review?.notes && row.outcome === 'match' && <p>{ne ? 'अघिल्लो टिप्पणी' : 'Previous review note'} · {row.calculation_details.prior_review.notes}</p>}
    {!ne && reason && <p>{reason}</p>}
    {ne && Object.entries(row.calculation_details.amounts || {}).map(([pair, item]) => Number(item.difference) > 0 &&
      <p key={pair}>{pairLabel(pair)} · {item.higher === 'Offer' ? 'अफर' : item.higher === 'Contract' ? 'करार' : 'DOFE'} मा {item.currency} {item.difference} बढी छ।</p>)}
    {ne && row.outcome === 'needs_review' && <p>मूल प्रमाण, रकम, मुद्रा र अवधि जाँच्नुहोस्।</p>}
    <details>
      <summary className="cursor-pointer font-semibold text-teal">{ne ? 'प्रमाण हेर्नुहोस्' : 'View evidence'}</summary>
      {Object.entries(pairs || {}).map(([pair, result]) => <p key={pair}>{ne ? pairLabel(pair) : pair} · {t.outcomes[result] || result}</p>)}
      {[evidence.offer_document, evidence.contract_document].map(doc => doc && <p key={doc.document_id} className="mt-2">
        {doc.filename} · {doc.source_location || '—'} · {ne ? 'मूल' : 'Original'} {doc.extracted_value ?? '—'} · {ne ? 'समीक्षा' : 'Reviewed'} {doc.reviewed_value ?? '—'}
      </p>)}
      {evidence.dofe_reference && <p>DOFE #{evidence.dofe_reference.lot_no} · {evidence.dofe_reference.skill_name} · {evidence.dofe_reference.ad_id} · {evidence.dofe_reference.retrieved_at}</p>}
    </details>
  </div>;
}
