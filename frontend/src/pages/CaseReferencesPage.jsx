import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, Search } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useI18n } from '../context/I18nContext';
import { useDofeRefresh } from '../features/dofe/useDofeRefresh';
import { CaseSubNav } from '../components/CaseSubNav';

export function CaseReferencesPage() {
  const { caseId } = useParams();
  const [caseData, setCaseData] = useState(null);
  const [lotQuery, setLotQuery] = useState('');
  const [countryQuery, setCountryQuery] = useState('');
  const [results, setResults] = useState(null);
  const [msg, setMsg] = useState('');
  const [query, setQuery] = useState('');
  const [revision, refresh] = useDofeRefresh(results?.refresh_at, Boolean(query));
  const { lang } = useI18n();
  const ne = lang === 'ne';

  const loadCase = async () => {
    const res = await apiRequest(`/cases/${caseId}`);
    setCaseData(res);
    if (res.dofe_lot_no && !lotQuery) {
      setLotQuery(res.dofe_lot_no);
    }
  };

  useEffect(() => {
    loadCase();
  }, [caseId]);

  const handleSearch = async (e) => {
    e.preventDefault();
    const params = new URLSearchParams({ page: '1', page_size: '10' });
    if (lotQuery.trim()) params.set('lot_no', lotQuery.trim());
    if (countryQuery.trim()) params.set('country', countryQuery.trim());
    setMsg('');
    setQuery(params.toString());
    refresh();
  };

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    setResults(null);
    apiRequest(`/references?${query}`, { signal: controller.signal, cache: 'no-store' })
      .then((res) => { if (!controller.signal.aborted) setResults(res); })
      .catch((err) => { if (!controller.signal.aborted) setMsg(ne ? 'खोज्न सकिएन। फेरि प्रयास गर्नुहोस्।' : err.message); });
    return () => controller.abort();
  }, [query, revision, ne]);

  const handleLink = async (lotNo, jobKey) => {
    setMsg('');
    try {
      await apiRequest(`/cases/${caseId}/reference`, {
        method: 'POST',
        body: JSON.stringify({ lot_no: lotNo, job_key: jobKey }),
      });
      setMsg(ne ? 'पद जोडियो र तुलना अद्यावधिक भयो।' : 'Linked DOFE role and updated the comparison.');
      loadCase();
    } catch (err) {
      setMsg(ne ? 'पद जोड्न सकिएन। कृपया फेरि जाँच्नुहोस्।' : err.message);
      refresh();
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#10263A]">{ne ? 'केसमा DOFE सन्दर्भ जोड्नुहोस्' : 'Link DOFE Reference to Case'}</h1>
      <CaseSubNav caseId={caseId} />

      {caseData?.selected_reference_snapshot && (
        <div className="bg-[#EAF7F4] border border-[#087F83]/30 rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 font-bold text-[#086467]">
            <CheckCircle2 className="w-5 h-5" />
            <span>
              {ne ? 'जोडिएको लट' : 'Linked lot'} #{caseData.dofe_lot_no} — {caseData.selected_reference_snapshot.skill_name}
            </span>
          </div>
          <p className="text-xs text-[#182532]">
            {ne ? 'कम्पनी' : 'Company'} · {caseData.selected_reference_snapshot.company_name || 'N/A'} • {ne ? 'तलब' : 'Salary'} ·{' '}
            {caseData.selected_reference_snapshot.salary_text || 'N/A'}{' '}
            {caseData.selected_reference_snapshot.currency || ''}
          </p>
        </div>
      )}

      {msg && <div className="p-3 rounded-xl bg-[#EAF7F4] text-[#23836B] text-sm font-medium">{msg}</div>}

      <form onSubmit={handleSearch} className="bg-white rounded-2xl border border-[#E1E8ED] p-5 grid sm:grid-cols-3 gap-3 shadow-sm">
        <input
          placeholder={ne ? 'DOFE लट नम्बर' : 'DOFE Lot Number'}
          value={lotQuery}
          onChange={(e) => setLotQuery(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] text-sm"
        />
        <input
          placeholder={ne ? 'गन्तव्य देश' : 'Destination Country'}
          value={countryQuery}
          onChange={(e) => setCountryQuery(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] text-sm"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#087F83] text-white text-sm font-semibold"
        >
          <Search className="w-4 h-4" /> {ne ? 'DOFE लट खोज्नुहोस्' : 'Search DOFE Records'}
        </button>
      </form>

      {results && !results.db_available && (
        <div className="p-4 rounded-xl bg-[#FFF7ED] border border-[#B76A18]/30 text-sm text-[#B76A18]">
          {results.notice}
        </div>
      )}

      {results?.total === 0 && <p role="status">{ne ? 'म्याद बाँकी भएको पुष्टि भएका लट भेटिएनन्।' : 'No matching lots have confirmed remaining application deadlines.'}</p>}
      {results?.items?.map((lot) => (
        <div key={lot.lot_no} className="bg-white rounded-2xl border border-[#E1E8ED] p-5 space-y-3 shadow-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <div>
              <span className="text-xs font-bold text-[#087F83]">{ne ? 'लट' : 'Lot'} #{lot.lot_no}</span>
              <h2 className="font-bold text-[#10263A]">{lot.company_name || (ne ? 'रोजगारदाता उल्लेख छैन' : 'Employer not listed')}</h2>
            </div>
            <span className="text-xs text-[#64748B]">{lot.country_name}</span>
          </div>
          <div className="divide-y divide-[#E1E8ED]">
            {lot.jobs.map((job) => (
              <div key={job.job_key} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm">
                  <span className="font-semibold text-[#10263A]">{job.skill_name}</span>
                  <span className="text-[#64748B] ml-2">
                    ({job.salary_text || 'N/A'} {job.currency || ''})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleLink(lot.lot_no, job.job_key)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#087F83] text-white text-xs font-semibold hover:bg-[#086467]"
                >
                  {ne ? 'तुलनाका लागि यो पद छान्नुहोस्' : 'Select This Role for Comparison'}
                </button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
