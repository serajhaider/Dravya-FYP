import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Clock, ExternalLink, HelpCircle, RefreshCw, Search } from 'lucide-react';
import { useDofeRefresh } from '../../features/dofe/useDofeRefresh';
import { fetchDofeReferences } from '../../features/dofe/dofeSearchApi';
import { normalizeNepaliDigits } from '../../features/home/numberUtils';
import { useI18n } from '../../context/I18nContext';

function formatKathmanduDate(iso) {
  if (!iso) return null;
  try {
    return new Intl.DateTimeFormat('en-NP', {
      timeZone: 'Asia/Kathmandu',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(new Date(iso));
  } catch {
    return null;
  }
}

export function DofeSearchSection({ lotInputRef }) {
  const { lang } = useI18n();
  const navigate = useNavigate();

  const [mode, setMode] = useState('lot'); // 'lot' | 'filters'
  const [showHint, setShowHint] = useState(false);
  const [lotNo, setLotNo] = useState('');
  const [country, setCountry] = useState('');
  const [skill, setSkill] = useState('');
  const [company, setCompany] = useState('');
  const [agency, setAgency] = useState('');

  const [previewData, setPreviewData] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(true);
  const [previewError, setPreviewError] = useState(false);

  const [revision] = useDofeRefresh(previewData?.refresh_at);
  const loadPreview = async (signal) => {
    setPreviewLoading(true);
    setPreviewData(null);
    setPreviewError(false);
    try {
      const res = await fetchDofeReferences({ page: 1, page_size: 3 }, { signal });
      if (!signal?.aborted) setPreviewData(res);
    } catch (err) {
      if (err.name !== 'AbortError') {
        setPreviewError(true);
        setPreviewData(null);
      }
    } finally {
      if (!signal?.aborted) setPreviewLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    loadPreview(controller.signal);
    return () => controller.abort();
  }, [revision]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (mode === 'lot') {
      const normalizedLot = normalizeNepaliDigits(lotNo).trim();
      if (normalizedLot) params.set('lot_no', normalizedLot);
    } else {
      if (country.trim()) params.set('country', country.trim());
      if (skill.trim()) params.set('skill', skill.trim());
      if (company.trim()) params.set('company', company.trim());
      if (agency.trim()) params.set('agency', agency.trim());
    }
    params.set('page', '1');
    navigate(`/references?${params.toString()}`);
  };

  // Up to 3 real shortcuts derived from returned lots
  const shortcuts = [];
  if (previewData?.items?.length) {
    for (const item of previewData.items) {
      if (shortcuts.length >= 3) break;
      const firstRole = item.jobs?.[0]?.skill_name;
      if (item.country_name && firstRole) {
        shortcuts.push({
          label: `${item.country_name} · ${firstRole}`,
          to: `/references?country=${encodeURIComponent(item.country_name)}&skill=${encodeURIComponent(firstRole)}&page=1`,
        });
      } else if (item.lot_no) {
        shortcuts.push({
          label: `Lot #${item.lot_no}`,
          to: `/references?lot_no=${encodeURIComponent(item.lot_no)}&page=1`,
        });
      }
    }
  }

  return (
    <section id="dofe-search" className="bg-[#F7F9FB] border-b border-[#E1E8ED] py-10 sm:py-12 scroll-mt-20">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 space-y-8">
        {/* Search Card */}
        <div className="bg-white rounded-2xl border border-[#E1E8ED] p-5 sm:p-7 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-[#0B252E]">
                {lang === 'ne'
                  ? 'लगइन नगरी DOFE अभिलेख खोज्नुहोस्'
                  : 'Find a DOFE record without logging in'}
              </h2>
              <p className="text-sm text-[#64748B] mt-1">
                {lang === 'ne'
                  ? 'द्रव्यले नेपालको वैदेशिक रोजगार विभाग (DOFE) बाट संकलित अभिलेख देखाउँछ।'
                  : "Dravya displays records collected from Nepal's Department of Foreign Employment."}
              </p>
            </div>
            <Link
              to="/references"
              className="text-sm font-semibold text-[#0D7A7A] hover:underline whitespace-nowrap"
            >
              {lang === 'ne' ? 'सबै अभिलेख हेर्नुहोस् →' : 'Browse all records →'}
            </Link>
          </div>

          {/* Two Accessible Modes */}
          <div className="inline-flex rounded-xl border border-[#E1E8ED] bg-[#F7F9FB] p-1 gap-1">
            <button
              type="button"
              onClick={() => setMode('lot')}
              className={`min-h-[44px] px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                mode === 'lot' ? 'bg-[#0B252E] text-white' : 'text-[#475569] hover:text-[#0B252E]'
              }`}
            >
              {lang === 'ne' ? 'मसँग लट नम्बर छ' : 'I have a lot number'}
            </button>
            <button
              type="button"
              onClick={() => setMode('filters')}
              className={`min-h-[44px] px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                mode === 'filters' ? 'bg-[#0B252E] text-white' : 'text-[#475569] hover:text-[#0B252E]'
              }`}
            >
              {lang === 'ne' ? 'लट नम्बर छैन' : "I don't have a lot number"}
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'lot' ? (
              <div className="space-y-2">
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="flex-1">
                    <label htmlFor="home-dofe-lot" className="sr-only">
                      {lang === 'ne' ? 'लट नम्बर' : 'DOFE Lot Number'}
                    </label>
                    <input
                      ref={lotInputRef}
                      id="home-dofe-lot"
                      type="text"
                      value={lotNo}
                      onChange={(e) => setLotNo(e.target.value)}
                      placeholder={
                        lang === 'ne'
                          ? 'लट नम्बर राख्नुहोस् (नेपाली वा अंग्रेजी अंक)'
                          : 'Enter lot number (Nepali or English digits)'
                      }
                      className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-[#CBD5E1] text-base text-[#0B252E]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D7A7A] hover:bg-[#0b6868] text-white text-sm font-semibold whitespace-nowrap"
                  >
                    <Search className="w-4 h-4" />
                    <span>
                      {lang === 'ne' ? 'आधिकारिक अभिलेख खोज्नुहोस्' : 'Search official records'}
                    </span>
                  </button>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setShowHint(!showHint)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D7A7A] hover:underline"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>{lang === 'ne' ? 'लट नम्बर कहाँ भेटिन्छ?' : 'Where do I find it?'}</span>
                  </button>
                  {showHint && (
                    <p className="mt-1.5 text-xs text-[#475569] bg-[#F7F9FB] border border-[#E1E8ED] rounded-xl p-3 max-w-xl">
                      {lang === 'ne'
                        ? 'वैदेशिक रोजगारको विज्ञापन सूचना (Vacancy Notice) वा अफर लेटरमा लट नम्बर हेर्नुहोस्, वा म्यानपावर एजेन्सीसँग माग्नुहोस्।'
                        : 'Look for the Lot Number on the vacancy notice or advertisement, or ask the recruitment agency directly.'}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="home-dofe-country" className="block text-xs font-semibold text-[#475569] mb-1">
                      {lang === 'ne' ? 'गन्तव्य देश' : 'Destination country'}
                    </label>
                    <input
                      id="home-dofe-country"
                      type="text"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      placeholder={lang === 'ne' ? 'उदा. Qatar, UAE' : 'e.g. Qatar, UAE'}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-base"
                    />
                  </div>
                  <div>
                    <label htmlFor="home-dofe-skill" className="block text-xs font-semibold text-[#475569] mb-1">
                      {lang === 'ne' ? 'काम / पद' : 'Job role'}
                    </label>
                    <input
                      id="home-dofe-skill"
                      type="text"
                      value={skill}
                      onChange={(e) => setSkill(e.target.value)}
                      placeholder={lang === 'ne' ? 'उदा. Construction, Cook' : 'e.g. Construction, Cook'}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-base"
                    />
                  </div>
                  <div>
                    <label htmlFor="home-dofe-company" className="block text-xs font-semibold text-[#475569] mb-1">
                      {lang === 'ne' ? 'रोजगारदाता (ऐच्छिक)' : 'Employer (optional)'}
                    </label>
                    <input
                      id="home-dofe-company"
                      type="text"
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-base"
                    />
                  </div>
                  <div>
                    <label htmlFor="home-dofe-agency" className="block text-xs font-semibold text-[#475569] mb-1">
                      {lang === 'ne' ? 'एजेन्सी (ऐच्छिक)' : 'Agency (optional)'}
                    </label>
                    <input
                      id="home-dofe-agency"
                      type="text"
                      value={agency}
                      onChange={(e) => setAgency(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-base"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D7A7A] hover:bg-[#0b6868] text-white text-sm font-semibold"
                >
                  <Search className="w-4 h-4" />
                  <span>{lang === 'ne' ? 'आधिकारिक अभिलेख खोज्नुहोस्' : 'Search official records'}</span>
                </button>
              </div>
            )}
          </form>

          {shortcuts.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              <span className="text-[#64748B] font-medium">
                {lang === 'ne' ? 'संकलित उदाहरण खोज:' : 'Quick searches:'}
              </span>
              {shortcuts.map((s) => (
                <Link
                  key={s.to}
                  to={s.to}
                  className="px-3 py-1.5 rounded-lg bg-[#F7F9FB] hover:bg-[#EAF7F4] border border-[#E1E8ED] font-medium text-[#0B252E]"
                >
                  {s.label}
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Collected DOFE Records Preview (max 3) */}
        <div className="bg-white rounded-2xl border border-[#E1E8ED] p-5 sm:p-7 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-bold text-[#0B252E]">
              {lang === 'ne' ? 'म्याद बाँकी रहेका DOFE लट' : 'DOFE lots within deadline'}
            </h3>
            <Link to="/references" className="text-sm font-semibold text-[#0D7A7A] hover:underline">
              {lang === 'ne' ? 'सबै अभिलेख हेर्नुहोस्' : 'View all records'}
            </Link>
          </div>

          {previewLoading ? (
            <div className="text-sm text-[#64748B] py-4">
              {lang === 'ne' ? 'अभिलेख लोड हुँदैछ...' : 'Loading collected DOFE records...'}
            </div>
          ) : previewError || previewData?.db_available === false ? (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">
                    {lang === 'ne'
                      ? 'DOFE सन्दर्भ डाटाबेस अहिले उपलब्ध छैन।'
                      : 'Collected DOFE records are temporarily unavailable.'}
                  </div>
                  <p className="text-xs mt-0.5">
                    {lang === 'ne'
                      ? 'तपाईं अझै पनि तलब तुलना, खर्च रेकर्ड र जाँचसूची प्रयोग गर्न सक्नुहुन्छ।'
                      : 'You can still use the salary comparison, expense calculator, and checklist below.'}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => loadPreview()}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-semibold"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{lang === 'ne' ? 'पुनः प्रयास' : 'Retry'}</span>
                </button>
                <a
                  href="https://foreignjob.dofe.gov.np/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B252E] text-white text-xs font-semibold"
                >
                  <span>{lang === 'ne' ? 'DOFE खोल्नुहोस्' : 'Open DOFE'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          ) : !previewData?.items?.length ? (
            <p className="text-sm text-[#64748B]">
              {lang === 'ne'
                ? 'अहिले आवेदन म्याद बाँकी रहेको पुष्टि भएका रोजगारीका अवसर छैनन्। पछि फेरि हेर्नुहोस्।'
                : 'No jobs with confirmed remaining application deadlines are currently available. Please check again later.'}
            </p>
          ) : (
            <>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E1E8ED] text-xs font-semibold uppercase text-[#64748B]">
                      <th className="py-2.5 pr-4">{lang === 'ne' ? 'लट नं.' : 'Lot'}</th>
                      <th className="py-2.5 pr-4">{lang === 'ne' ? 'देश' : 'Country'}</th>
                      <th className="py-2.5 pr-4">{lang === 'ne' ? 'रोजगारदाता' : 'Employer'}</th>
                      <th className="py-2.5 pr-4">{lang === 'ne' ? 'पद' : 'Role(s)'}</th>
                      <th className="py-2.5 pr-4">{lang === 'ne' ? 'आवेदन म्याद (नेपाल)' : 'Application deadline (Nepal)'}</th>
                      <th className="py-2.5 text-right">{lang === 'ne' ? 'विवरण' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E1E8ED]">
                    {previewData.items.slice(0, 3).map((item) => {
                      const deadline = formatKathmanduDate(item.deadline_at);
                      const roleText =
                        item.jobs?.length > 1
                          ? `${item.jobs[0].skill_name} (+${item.jobs.length - 1})`
                          : item.jobs?.[0]?.skill_name || '—';
                      return (
                        <tr key={item.lot_no}>
                          <td className="py-3 pr-4 font-bold text-[#0B252E]">#{item.lot_no}</td>
                          <td className="py-3 pr-4 text-[#475569]">{item.country_name || '—'}</td>
                          <td className="py-3 pr-4 text-[#182532]">{item.company_name || '—'}</td>
                          <td className="py-3 pr-4 text-[#475569]">{roleText}</td>
                          <td className="py-3 pr-4 text-xs text-[#64748B]">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              <span>{deadline || (lang === 'ne' ? 'मिति अज्ञात' : 'Date unknown')}</span>
                            </span>
                          </td>
                          <td className="py-3 text-right">
                            <Link
                              to={`/references/${encodeURIComponent(item.lot_no)}`}
                              className="text-xs font-semibold text-[#0D7A7A] hover:underline"
                            >
                              {lang === 'ne' ? 'विवरण हेर्नुहोस्' : 'View details'}
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="md:hidden space-y-3">
                {previewData.items.slice(0, 3).map((item) => {
                  const deadline = formatKathmanduDate(item.deadline_at);
                  const roleText =
                    item.jobs?.length > 1
                      ? `${item.jobs[0].skill_name} (+${item.jobs.length - 1})`
                      : item.jobs?.[0]?.skill_name || '—';
                  return (
                    <div key={item.lot_no} className="rounded-xl border border-[#E1E8ED] p-3.5 space-y-1.5 text-xs">
                      <div className="flex justify-between font-bold text-[#0B252E]">
                        <span>Lot #{item.lot_no}</span>
                        <span>{item.country_name || '—'}</span>
                      </div>
                      <div className="text-[#182532]">{item.company_name || '—'}</div>
                      <div className="text-[#475569]">{roleText}</div>
                      <div className="flex justify-between items-center pt-1.5 border-t border-[#E1E8ED]">
                        <span className="text-[#64748B]">
                          {deadline || (lang === 'ne' ? 'मिति अज्ञात' : 'Date unknown')}
                        </span>
                        <Link
                          to={`/references/${encodeURIComponent(item.lot_no)}`}
                          className="font-semibold text-[#0D7A7A]"
                        >
                          {lang === 'ne' ? 'विवरण हेर्नुहोस्' : 'View details'}
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* Compact Official Checks Row */}
          <div className="pt-4 border-t border-[#E1E8ED] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#475569]">
            <span>
              {lang === 'ne'
                ? 'लट विवरणले मागपत्र देखाउँछ; अन्तिम श्रम स्वीकृति (Shram Swikriti) व्यक्तिगत श्रमिकको लागि हुन्छ।'
                : 'A lot describes a recruitment record, while final labour approval concerns the individual worker. Keep passport and sticker numbers on the official site.'}
            </span>
            <div className="flex flex-wrap gap-3 shrink-0 font-semibold text-[#0D7A7A]">
              <a
                href="https://foreignjob.dofe.gov.np/Home/RecruitmentAgency"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:underline"
              >
                <span>{lang === 'ne' ? 'DOFE म्यानपावर खोज' : 'Find a recruitment agency on DOFE'}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href="https://foreignjob.dofe.gov.np/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:underline"
              >
                <span>{lang === 'ne' ? 'अन्तिम श्रम स्वीकृति जाँच' : 'Check final labour approval on DOFE'}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
