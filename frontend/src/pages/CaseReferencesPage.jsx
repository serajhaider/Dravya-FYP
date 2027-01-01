import { Listing } from '../components/LotReview';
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

  const [selection, select] = useState(null);
  const [busy, setBusy] = useState(false);
  const loadCase = async () => {
    const res = await apiRequest(`/cases/${caseId}`);
    setCaseData(res);
    if (res.dofe_lot_no && !lotQuery) {
      setLotQuery(res.dofe_lot_no);
    }
  };

  useEffect(() => {
    loadCase().catch(err => setMsg(err.message));
  }, [caseId]);

  const handleSearch = async (e) => {
    e.preventDefault();
    const params = new URLSearchParams({ page: '1', page_size: '10', quick_filter: 'interviews' });
    if (lotQuery.trim()) params.set('lot_no', lotQuery.trim().replace(/[०-९]/g, d => String('०१२३४५६७८९'.indexOf(d))));
    if (countryQuery.trim()) params.set('country', countryQuery.trim());
    setMsg('');
    setQuery(params.toString());
    refresh();
  };

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    setResults(null);
    select(null);
    const params = new URLSearchParams(query);
    const lot = params.get('lot_no');
    const country = params.get('country')?.toLowerCase();
    if (lot) {
      apiRequest('/cases/' + caseId + '/reference/' + encodeURIComponent(lot), { signal: controller.signal })
        .then(res => {
          if (controller.signal.aborted) return;
          const jobs = res.jobs.filter(j => !country || j.country_name.toLowerCase().includes(country));
          const notices = {
            unavailable: ne ? 'स्रोत हाल उपलब्ध छैन।' : 'Source unavailable. Try again later.',
            invalid: ne ? 'लट नम्बर अङ्कमा लेख्नुहोस्।' : 'Enter a numeric lot number.',
            unknown: ne ? 'यो लट भेटिएन।' : 'Unknown lot in stored DOFE records.',
            conflict: ne ? 'परिचय पुष्टि भएन।' : 'Identity is conflicting or unverified. Linking is disabled.',
            incomplete: ne ? 'अभिलेख भेटियो। प्रमाण अपुग छ।' : 'Stored listing found. Identity evidence is incomplete.',
            partial: ne ? 'अपुष्ट पद छान्न सकिँदैन।' : 'Roles with incomplete evidence cannot be selected.',
          };
          setMsg(notices[res.status] || (!jobs.length ? (ne ? 'देश मिलेन।' : 'No matching country.') : ''));
          setResults({ db_available: true, listings: res.listings, items: jobs.map(job => ({ ...job, jobs: [job] })) });
        }).catch(err => { if (!controller.signal.aborted) setMsg(err.message); });
      return () => controller.abort();
    }
    apiRequest(`/references?${query}`, { signal: controller.signal, cache: 'no-store' })
      .then((res) => { if (!controller.signal.aborted) setResults(res); })
      .catch((err) => { if (!controller.signal.aborted) setMsg(ne ? 'खोज्न सकिएन। फेरि प्रयास गर्नुहोस्।' : err.message); });
    return () => controller.abort();
  }, [query, revision, ne, caseId]);

  const handleLink = async (lotNo, jobKey) => {
    if (jobKey && caseData?.selected_reference_snapshot &&
        !window.confirm(ne ? 'पुरानो सन्दर्भ बदल्ने हो?' : 'Replace the saved reference?')) return;
    setMsg('');
    setBusy(true);
    try {
      await apiRequest(`/cases/${caseId}/reference`, {
        method: jobKey ? 'POST' : 'DELETE',
        body: jobKey ? JSON.stringify({ lot_no: lotNo, job_key: jobKey, previous_job_key: caseData?.selected_reference_snapshot?.job_key ?? null }) : undefined,
      });
      select(null);
      setMsg(!jobKey ? (ne ? "हटाइयो" : "Reference removed.") : ne ? 'पद जोडियो र तुलना अद्यावधिक भयो।' : 'Linked DOFE role and updated the comparison.');
      loadCase().catch(err => setMsg(err.message));
    } catch (err) {
      setMsg(ne ? 'पद जोड्न सकिएन। कृपया फेरि जाँच्नुहोस्।' : err.message);
      refresh();
    } finally { setBusy(false); }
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
            {caseData.selected_reference_snapshot.salary_text ?? 'N/A'}{' '}
            {caseData.selected_reference_snapshot.currency || ''}
          </p>
          <RoleSource role={caseData.selected_reference_snapshot} ne={ne} />
          <button type="button" disabled={busy} className="text-sm text-red-700 underline" onClick={() => handleLink(null, null)}>
            {ne ? 'सम्बन्ध हटाउनुहोस्' : 'Unlink reference'}
          </button>
        </div>
      )}

      {msg && <div className="p-3 rounded-xl bg-[#EAF7F4] text-[#23836B] text-sm font-medium">{msg}</div>}

      <form onSubmit={handleSearch} className="bg-white rounded-2xl border border-[#E1E8ED] p-5 grid sm:grid-cols-3 gap-3 shadow-sm">
        <input
          placeholder={ne ? 'DOFE लट नम्बर' : 'DOFE Lot Number'}
          value={lotQuery}
          onChange={(e) => setLotQuery(e.target.value)}
          className="min-w-0 px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] text-sm"
        />
        <input
          placeholder={ne ? 'गन्तव्य देश' : 'Destination Country'}
          value={countryQuery}
          onChange={(e) => setCountryQuery(e.target.value)}
          className="min-w-0 px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] text-sm"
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

      {results?.search_type === 'interviews' && <p className="text-sm text-slate-600">{ne ? 'पद जाँच्न लट नम्बर खोज्नुहोस्।' : 'Interview schedules only. Enter the exact lot number to check role evidence.'}</p>}
      {results?.total === 0 && <p role="status">{ne ? 'मिल्ने आगामी अन्तर्वार्ता छैनन्।' : 'No upcoming interviews match this search.'}</p>}
      {results?.listings?.map((role,i) => <Listing role={role} key={i} />)}
      {results?.items?.map((lot) => (
        <div key={lot.job_key || lot.lot_no} className="bg-white rounded-2xl border border-[#E1E8ED] p-5 space-y-3 shadow-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <div>
              <span className="text-xs font-bold text-[#087F83]">{ne ? 'लट' : 'Lot'} #{lot.lot_no}</span>
              <h2 className="font-bold text-[#10263A]">{lot.company_name || lot.jobs[0]?.company_name || (ne ? 'रोजगारदाता उल्लेख छैन' : 'Employer not listed')}</h2>
            </div>
            <span className="text-xs text-[#64748B]">{lot.country_name || lot.jobs[0]?.country_name}</span>
          </div>
          <RoleSource role={lot} ne={ne} />
          <div className="divide-y divide-[#E1E8ED]">
            {lot.jobs.map((job) => (
              <div key={job.job_key || [job.listing_id, job.ad_id, job.skill_name].join("-")} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm">
                  <span className="font-semibold text-[#10263A]">{job.skill_name}</span>
                  <span className="text-[#64748B] ml-2">
                    ({job.salary_text ?? 'N/A'} {job.currency || ''})
                  </span>
                </div>
                {job.job_key ? <button
                  type="button"
                  disabled={busy}
                  onClick={() => selection === job.job_key ? handleLink(lot.lot_no, job.job_key) : select(job.job_key)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#087F83] text-white text-xs font-semibold hover:bg-[#086467]"
                >
                  {selection === job.job_key ? (ne ? 'पद पुष्टि गर्नुहोस्' : 'Confirm ' + job.skill_name) : ne ? 'तुलनाका लागि यो पद छान्नुहोस्' : 'Select This Role for Comparison'}
                </button> : <button className="text-sm font-semibold text-teal underline" type="button"
                  onClick={() => {
                    setLotQuery(lot.lot_no);
                    setQuery(new URLSearchParams({ lot_no: lot.lot_no }).toString());
                  }}>
                  {ne ? 'लट नम्बर खोज्नुहोस्' : 'Search by lot number'}
                </button>}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function RoleSource({ role, ne }) {
  if (!role?.historical) return null;
  return <div className="space-y-1 text-xs leading-relaxed text-slate-600 break-words">
    <p>{role.country_name} · {role.agency}</p>
    <p>{ne ? 'विज्ञापन' : 'Archived ad'} #{role.ad_id} · {ne ? 'चरण' : 'Round'} {role.master_lot_id} · {new Date(role.retrieved_at).toLocaleString('en-GB', { timeZone: 'Asia/Kathmandu' })} NPT</p>
    <p className="text-amber-800">{ne ? 'ऐतिहासिक विवरण मात्र। विज्ञापन नम्बर पुनः प्रयोग हुन सक्छ। आवेदन खुला भएको पुष्टि छैन।' : 'Historical comparison only. Ad IDs can be reused. Application availability is unconfirmed.'}</p>
    <a className="text-teal underline" target="_blank" rel="noreferrer" href={role.source_url}>{ne ? 'पूर्व स्वीकृति' : 'Official pre-permission'}</a>
  </div>;
}
