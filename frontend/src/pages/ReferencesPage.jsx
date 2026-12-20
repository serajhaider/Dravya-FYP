import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Briefcase, Clock, ExternalLink, Search } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { normalizeNepaliDigits } from '../features/home/numberUtils';

function filtersFromParams(params) {
  return {
    lot_no: params.get('lot_no') || '',
    country: params.get('country') || '',
    company: params.get('company') || '',
    skill: params.get('skill') || '',
    agency: params.get('agency') || '',
    currency: params.get('currency') || '',
  };
}

export function ReferencesPage() {
  const { lang } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState(() => filtersFromParams(searchParams));
  const committedFilterKey = useRef(JSON.stringify(filtersFromParams(searchParams)));
  const [selectedSkills, setSelectedSkills] = useState(
    (searchParams.get('skill') || '').split('|').filter(Boolean),
  );
  const [skillDraft, setSkillDraft] = useState('');
  const [skillMenuOpen, setSkillMenuOpen] = useState(false);
  const [countryMenuOpen, setCountryMenuOpen] = useState(false);
  const [options, setOptions] = useState({ countries: [], roles: [], families: [] });
  const [optionsError, setOptionsError] = useState('');
  const [optionsRetry, setOptionsRetry] = useState(0);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const requestedPage = Number(searchParams.get('page') || 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const quickFilter = searchParams.get('quick_filter') || 'all';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const reqSeq = useRef(0);

  const loadRefs = async (activeFilters, targetPage, signal) => {
    const seq = ++reqSeq.current;
    setLoading(true);
    const params = new URLSearchParams({ page: String(targetPage), page_size: '12' });
    if (quickFilter !== 'all') params.set('quick_filter', quickFilter);
    Object.entries(activeFilters).forEach(([k, v]) => {
      const cleaned = k === 'lot_no' ? normalizeNepaliDigits(v).trim() : (v || '').trim();
      if (cleaned) params.set(k, cleaned);
    });
    try {
      const res = await apiRequest(`/references?${params.toString()}`, { signal });
      if (seq === reqSeq.current) {
        setData(res);
        setError('');
      }
    } catch (err) {
      if (err.name !== 'AbortError' && seq === reqSeq.current) {
        setData(null);
        setError(err.message);
      }
    } finally {
      if (seq === reqSeq.current) setLoading(false);
    }
  };

  useEffect(() => {
    const nextFilters = filtersFromParams(searchParams);
    const nextFilterKey = JSON.stringify(nextFilters);
    if (nextFilterKey !== committedFilterKey.current) {
      committedFilterKey.current = nextFilterKey;
      setFilters(nextFilters);
      setSelectedSkills((nextFilters.skill || '').split('|').filter(Boolean));
      setSkillDraft('');
    }
    const controller = new AbortController();
    loadRefs(nextFilters, page, controller.signal);
    return () => controller.abort();
  }, [searchParams, retry]);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest('/references/options', { signal: controller.signal })
      .then((response) => {
        setOptions(response);
        setOptionsError('');
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setOptionsError(lang === 'ne' ? 'देश र कामका सुझाव लोड भएनन्।' : err.message);
        }
      });
    return () => controller.abort();
  }, [lang, optionsRetry]);

  useEffect(() => {
    if (data && !loading) {
      const lastPage = Math.max(1, Math.ceil(data.total / (data.page_size || 12)));
      if (page > lastPage) setPage(lastPage);
    }
  }, [data, loading, page]);

  const setPage = (nextPage) => {
    const next = new URLSearchParams(searchParams);
    next.set('page', String(nextPage));
    setSearchParams(next);
  };

  const handleSearch = (e) => {
    e.preventDefault();
    const next = new URLSearchParams();
    const skillTerms = [...selectedSkills, skillDraft.trim()].filter(Boolean);
    Object.entries(filters).forEach(([k, v]) => {
      if (k === 'skill') return;
      const cleaned = k === 'lot_no' ? normalizeNepaliDigits(v).trim() : (v || '').trim();
      if (cleaned) next.set(k, cleaned);
    });
    if (skillTerms.length) next.set('skill', skillTerms.join('|'));
    setSelectedSkills(skillTerms);
    setSkillDraft('');
    if (quickFilter !== 'all') next.set('quick_filter', quickFilter);
    next.set('page', '1');
    setSearchParams(next);
  };

  const selectQuickFilter = (value) => {
    const next = new URLSearchParams(searchParams);
    if (value === 'all') next.delete('quick_filter');
    else next.set('quick_filter', value);
    next.set('page', '1');
    setSearchParams(next);
  };

  const addSkill = (skill) => {
    setSelectedSkills((current) => (current.includes(skill) ? current : [...current, skill]));
    setSkillDraft('');
    setSkillMenuOpen(false);
  };

  const skillSuggestions = options.roles.filter((role) =>
    role.toLocaleLowerCase().includes(skillDraft.toLocaleLowerCase()),
  ).slice(0, 12);
  const familySuggestions = options.families.filter((family) =>
    family.label.toLocaleLowerCase().includes(skillDraft.toLocaleLowerCase()) ||
    family.key.includes(skillDraft.toLocaleLowerCase()),
  );
  const countrySuggestions = options.countries.filter((country) =>
    country.toLocaleLowerCase().includes(filters.country.toLocaleLowerCase()),
  );
  const formatDeadline = (value) => {
    if (!value) return lang === 'ne' ? 'मिति उपलब्ध छैन' : 'Date unavailable';
    return new Intl.DateTimeFormat(lang === 'ne' ? 'ne-NP' : 'en-NP', {
      timeZone: 'Asia/Kathmandu',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value));
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#10263A]">
          {lang === 'ne' ? 'DOFE सन्दर्भ खोज' : 'DOFE Reference Search'}
        </h1>
        <p className="text-sm text-[#64748B] mt-1">
          {lang === 'ne'
            ? 'संकलित वैदेशिक रोजगार विभाग (DOFE) का लट विवरण र पदहरू खोज्नुहोस्।'
            : 'Search collected Department of Foreign Employment (DOFE) reference lots. Multiple job roles per lot are displayed separately.'}
        </p>
      </div>

      <form
        onSubmit={handleSearch}
        className="bg-white rounded-2xl border border-[#E1E8ED] p-4 sm:p-5 grid sm:grid-cols-2 lg:grid-cols-6 gap-3 shadow-sm"
      >
        <input
          placeholder={lang === 'ne' ? 'लट नम्बर' : 'Lot Number'}
          value={filters.lot_no}
          onChange={(e) => setFilters({ ...filters, lot_no: e.target.value })}
          className="px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] text-sm"
        />
        <div className="relative">
          <label htmlFor="reference-country" className="sr-only">
            {lang === 'ne' ? 'गन्तव्य देश' : 'Country'}
          </label>
          <input
            id="reference-country"
            autoComplete="off"
            placeholder={lang === 'ne' ? 'गन्तव्य देश खोज्नुहोस्' : 'Search country'}
            value={filters.country}
            onFocus={() => setCountryMenuOpen(true)}
            onChange={(e) => setFilters({ ...filters, country: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] text-sm"
          />
          {countryMenuOpen && (
            <div className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-[#CBD5E1] bg-white p-1 shadow-lg" role="listbox" aria-label={lang === 'ne' ? 'देश छान्नुहोस्' : 'Choose a country'}>
              <button
                type="button"
                role="option"
                aria-selected={!filters.country}
                onClick={() => {
                  setFilters({ ...filters, country: '' });
                  setCountryMenuOpen(false);
                }}
                className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-[#EAF7F4]"
              >
                {lang === 'ne' ? 'सबै देश' : 'All countries'}
              </button>
              {countrySuggestions.map((country) => (
                <button
                  type="button"
                  role="option"
                  aria-selected={filters.country === country}
                  key={country}
                  onClick={() => {
                    setFilters({ ...filters, country });
                    setCountryMenuOpen(false);
                  }}
                  className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-[#EAF7F4]"
                >
                  {country}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setCountryMenuOpen(false)}
                className="w-full rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#087F83]"
              >
                {lang === 'ne' ? 'बन्द गर्नुहोस्' : 'Close'}
              </button>
            </div>
          )}
        </div>
        <input
          placeholder={lang === 'ne' ? 'कम्पनी / रोजगारदाता' : 'Company / Employer'}
          value={filters.company}
          onChange={(e) => setFilters({ ...filters, company: e.target.value })}
          className="px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] text-sm"
        />
        <div className="relative">
          <label htmlFor="reference-skill" className="sr-only">
            {lang === 'ne' ? 'काम वा सीप' : 'Job or skill'}
          </label>
          <input
            id="reference-skill"
            autoComplete="off"
            placeholder={lang === 'ne' ? 'काम वा सीप' : 'Job Position / Skill'}
            value={skillDraft}
            onFocus={() => setSkillMenuOpen(true)}
            onChange={(e) => setSkillDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setSkillMenuOpen(false);
              if (e.key === 'Enter' && skillDraft.trim()) {
                e.preventDefault();
                addSkill(skillDraft.trim());
              }
            }}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] text-sm"
          />
          {skillMenuOpen && (
            <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-[#CBD5E1] bg-white p-1 shadow-lg" role="listbox" aria-label={lang === 'ne' ? 'कामका सुझाव' : 'Occupation suggestions'}>
              {familySuggestions.map((family) => (
                <button
                  type="button"
                  role="option"
                  key={family.key}
                  onClick={() => addSkill(family.key)}
                  className="w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-[#0B252E] hover:bg-[#EAF7F4]"
                >
                  {family.label}
                </button>
              ))}
              {skillSuggestions.map((role) => (
                <button
                  type="button"
                  role="option"
                  key={role}
                  onClick={() => addSkill(role)}
                  className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-[#EAF7F4]"
                >
                  {role}
                </button>
              ))}
              {!skillSuggestions.length && !familySuggestions.length && (
                <p className="px-3 py-2 text-xs text-[#64748B]">
                  {lang === 'ne' ? 'थप काम लेखेर Enter थिच्नुहोस्।' : 'Type a job and press Enter to add it.'}
                </p>
              )}
            </div>
          )}
          {selectedSkills.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {selectedSkills.map((skill) => (
                <span key={skill} className="inline-flex items-center gap-1 rounded-full bg-[#EAF7F4] px-2.5 py-1 text-[11px] font-semibold text-[#086467]">
                  {options.families.find((family) => family.key === skill)?.label || skill}
                  <button
                    type="button"
                    aria-label={`${lang === 'ne' ? 'हटाउनुहोस्' : 'Remove'} ${skill}`}
                    onClick={() => setSelectedSkills((current) => current.filter((item) => item !== skill))}
                    className="font-bold hover:text-[#0B252E]"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
        <input
          placeholder={lang === 'ne' ? 'मुद्रा (उदा. AED)' : 'Currency (e.g. AED)'}
          value={filters.currency}
          onChange={(e) => setFilters({ ...filters, currency: e.target.value })}
          className="px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] text-sm"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold"
        >
          <Search className="w-4 h-4" />
          <span>{lang === 'ne' ? 'खोज्नुहोस्' : 'Search'}</span>
        </button>
      </form>

      <div className="flex flex-wrap gap-2" role="group" aria-label={lang === 'ne' ? 'लटको म्यादअनुसार छान्नुहोस्' : 'Filter by lot date'}>
        {[
          ['all', lang === 'ne' ? 'म्याद बाँकी रहेका सबै लट' : 'All open lots'],
          ['added_today', lang === 'ne' ? 'आज द्रव्यमा थपिएका लट' : 'Added to Dravya today'],
          ['closing_today', lang === 'ne' ? 'आज म्याद सकिने लट' : 'Closing today'],
          ['closing_tomorrow', lang === 'ne' ? 'भोलि म्याद सकिने लट' : 'Closing tomorrow'],
        ].map(([value, label]) => (
          <button
            type="button"
            key={value}
            aria-pressed={quickFilter === value}
            onClick={() => selectQuickFilter(value)}
            className={`min-h-10 rounded-full border px-3 py-2 text-xs font-semibold ${
              quickFilter === value
                ? 'border-[#0D7A7A] bg-[#0D7A7A] text-white'
                : 'border-[#E1E8ED] bg-white text-[#475569] hover:border-[#0D7A7A]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {data?.eligibility && (
        <div className="rounded-xl border border-[#F2D59B] bg-[#FFF9E8] p-3 text-xs leading-relaxed text-[#744B16]">
          {lang === 'ne'
            ? 'यी नतिजा संकलित DOFE म्यादका आधारमा छानिएका हुन्। संकलनमा हालको खुला/बन्द स्थिति उपलब्ध छैन, त्यसैले आधिकारिक पोर्टलमा पुष्टि गर्नुहोस्।'
            : data.eligibility.notice}
        </div>
      )}

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-[#B76A18]/30 bg-[#FFF7ED] p-4 text-sm text-[#9A5A12]" role="alert">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="flex-1">
            <p>{lang === 'ne' ? 'DOFE अभिलेख खोज्न सकिएन।' : error}</p>
            <button type="button" onClick={() => setRetry((count) => count + 1)} className="mt-2 font-semibold underline">
              {lang === 'ne' ? 'फेरि प्रयास गर्नुहोस्' : 'Try again'}
            </button>
          </div>
        </div>
      )}
      {optionsError && (
        <p className="text-xs text-[#64748B]" role="status">
          {optionsError}{' '}
          <button type="button" onClick={() => setOptionsRetry((count) => count + 1)} className="font-semibold text-[#087F83] underline">
            {lang === 'ne' ? 'फेरि प्रयास गर्नुहोस्' : 'Retry suggestions'}
          </button>
        </p>
      )}

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-44 rounded-2xl bg-white border border-[#E1E8ED] animate-pulse" />
          ))}
        </div>
      ) : error ? null : data?.items?.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E1E8ED] p-10 text-center text-[#64748B]">
          {lang === 'ne'
            ? 'तपाईंको खोजीसँग मिल्ने म्याद बाँकी भएका लट भेटिएनन्।'
            : 'No matching open lots found.'}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {data?.items?.map((lot) => (
            <div key={lot.lot_no} className="bg-white rounded-2xl border border-[#E1E8ED] p-5 shadow-sm flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-[#EAF7F4] text-[#086467] text-xs font-bold">
                    Lot #{lot.lot_no}
                  </span>
                  <span className="text-xs text-[#64748B]">{lot.country_name || (lang === 'ne' ? 'देश उपलब्ध छैन' : 'Country N/A')}</span>
                </div>
                <h2 className="font-bold text-[#10263A] line-clamp-2">{lot.company_name || (lang === 'ne' ? 'रोजगारदाता उल्लेख छैन' : 'Employer not listed')}</h2>
                {lot.recruitment_agency && (
                  <p className="text-xs text-[#64748B]">{lang === 'ne' ? 'भर्ना एजेन्सी:' : 'Agency:'} {lot.recruitment_agency}</p>
                )}
                <div className="pt-2 space-y-1">
                  <div className="text-xs font-semibold text-[#64748B] flex items-center gap-1">
                    <Briefcase className="w-3.5 h-3.5" />
                    <span>{lot.job_count} {lot.job_count === 1 ? (lang === 'ne' ? 'पद' : 'role') : (lang === 'ne' ? 'पदहरू' : 'roles')}:</span>
                  </div>
                  {lot.jobs.slice(0, 3).map((j) => (
                    <div key={j.job_key} className="text-xs flex justify-between gap-2 bg-[#F7F9FB] px-2.5 py-1.5 rounded-lg">
                      <span className="font-medium text-[#182532] truncate">{j.skill_name}</span>
                      <span className="text-[#087F83] font-semibold shrink-0">
                        {j.salary_text || (lang === 'ne' ? 'उल्लेख छैन' : 'N/A')} {j.currency || ''}
                      </span>
                    </div>
                  ))}
                  {lot.jobs.length > 3 && (
                    <div className="text-xs text-[#64748B]">
                      +{lot.jobs.length - 3} {lang === 'ne' ? 'थप पदहरू' : 'more roles...'}
                    </div>
                  )}
                  <p className="pt-1 text-[11px] text-[#64748B]">
                    {lang === 'ne' ? 'म्याद:' : 'Deadline:'} {formatDeadline(lot.deadline_at)}
                  </p>
                </div>
              </div>
              <div className="pt-3 border-t border-[#E1E8ED] flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#64748B] flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {lang === 'ne' ? 'अन्तिम पटक जाँचिएको:' : 'Last checked:'}{' '}
                  {lot.retrieved_at
                    ? new Intl.DateTimeFormat(lang === 'ne' ? 'ne-NP' : 'en-NP', {
                        timeZone: 'Asia/Kathmandu',
                        dateStyle: 'medium',
                      }).format(new Date(lot.retrieved_at))
                    : lang === 'ne' ? 'मिति उपलब्ध छैन' : 'Date unavailable'}
                </span>
                <Link
                  to={`/references/${encodeURIComponent(lot.lot_no)}`}
                  className="text-sm font-semibold text-[#087F83] hover:text-[#086467]"
                >
                  {lang === 'ne' ? 'लटको विवरण हेर्नुहोस् →' : 'View Lot Details →'}
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {data?.total > (data?.page_size || 12) && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage(Math.max(1, page - 1))}
            className="px-4 py-2 rounded-lg bg-white border border-[#E1E8ED] text-sm disabled:opacity-50"
          >
            {lang === 'ne' ? 'अघिल्लो' : 'Previous'}
          </button>
          <span className="text-sm text-[#64748B]">
            {lang === 'ne'
              ? `पृष्ठ ${page} / ${Math.ceil(data.total / (data.page_size || 12))}`
              : `Page ${page} of ${Math.ceil(data.total / (data.page_size || 12))}`}
          </span>
          <button
            type="button"
            disabled={page * (data.page_size || 12) >= data.total || loading}
            onClick={() => setPage(page + 1)}
            className="px-4 py-2 rounded-lg bg-white border border-[#E1E8ED] text-sm disabled:opacity-50"
          >
            {lang === 'ne' ? 'अर्को' : 'Next'}
          </button>
        </div>
      )}
    </div>
  );
}

export function ReferenceDetailPage() {
  const { lot } = useParams();
  const { user } = useAuth();
  const { lang } = useI18n();
  const navigate = useNavigate();
  const [detail, setDetail] = useState(null);
  const [cases, setCases] = useState([]);
  const [selectedCaseId, setSelectedCaseId] = useState('');
  const [linkingMsg, setLinkingMsg] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const res = await apiRequest(`/references/${encodeURIComponent(lot)}`);
        setDetail(res);
      } catch (err) {
        setDetail({ found: false, notice: err.message });
      } finally {
        setLoading(false);
      }
      if (user) {
        try {
          const myCases = await apiRequest('/cases');
          setCases(myCases);
          if (myCases.length > 0) setSelectedCaseId(String(myCases[0].id));
        } catch {
          // ignore
        }
      }
    })();
  }, [lot, user]);

  const handleLinkRole = async (jobKey) => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (!selectedCaseId) {
      navigate('/cases/create');
      return;
    }
    setLinkingMsg('');
    try {
      await apiRequest(`/cases/${selectedCaseId}/reference`, {
        method: 'POST',
        body: JSON.stringify({ lot_no: detail.lot_no, job_key: jobKey }),
      });
      setLinkingMsg('Linked! Redirecting to case comparison...');
      setTimeout(() => navigate(`/cases/${selectedCaseId}/comparison`), 700);
    } catch (err) {
      setLinkingMsg(err.message);
    }
  };

  const handleStartVerification = (job) => {
    const target = `/cases/create?lot_no=${encodeURIComponent(detail.lot_no)}&job_key=${encodeURIComponent(job.job_key)}`;
    navigate(user ? target : `/login?next=${encodeURIComponent(target)}`);
  };

  if (loading) return <div className="max-w-5xl mx-auto p-8 text-[#64748B]">{lang === 'ne' ? 'DOFE लटको विवरण लोड हुँदैछ...' : 'Loading DOFE lot details...'}</div>;

  if (!detail?.found) {
    return (
      <div className="max-w-3xl mx-auto p-8 space-y-4">
        <Link to="/references" className="inline-flex items-center gap-1.5 text-sm text-[#087F83] font-medium">
          <ArrowLeft className="w-4 h-4" /> {lang === 'ne' ? 'DOFE खोजमा फर्कनुहोस्' : 'Back to DOFE Search'}
        </Link>
        <div className="p-6 rounded-2xl bg-white border border-[#E1E8ED] text-[#64748B]">
          {lang === 'ne'
            ? 'यो लटको विवरण भेटिएन वा संकलित अभिलेखमा यसको म्याद बाँकी छैन। आधिकारिक DOFE पोर्टलमा हालको स्थिति पुष्टि गर्नुहोस्।'
            : detail?.notice || 'DOFE lot not found.'}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <Link to="/references" className="inline-flex items-center gap-1.5 text-sm text-[#087F83] font-medium">
        <ArrowLeft className="w-4 h-4" /> {lang === 'ne' ? 'DOFE खोजमा फर्कनुहोस्' : 'Back to DOFE Search'}
      </Link>

      <div className="bg-white rounded-2xl border border-[#E1E8ED] p-6 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="px-3 py-1 rounded-lg bg-[#EAF7F4] text-[#086467] text-xs font-bold">
              {lang === 'ne' ? 'DOFE लट' : 'DOFE Lot'} #{detail.lot_no}
            </span>
            <h1 className="text-2xl font-bold text-[#10263A] mt-2">{detail.company_name || (lang === 'ne' ? 'रोजगारदाता उल्लेख छैन' : 'Employer not specified')}</h1>
            <p className="text-sm text-[#64748B]">
              {lang === 'ne' ? 'देश:' : 'Country:'} <strong>{detail.country_name || 'N/A'}</strong> • {lang === 'ne' ? 'एजेन्सी:' : 'Agency:'}{' '}
              <strong>{detail.recruitment_agency || 'N/A'}</strong>
            </p>
          </div>
          {detail.source_url && (
            <a
              href={detail.source_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E1E8ED] text-xs font-semibold text-[#087F83] hover:bg-[#EAF7F4]/40"
            >
              <span>{lang === 'ne' ? 'आधिकारिक DOFE स्रोत' : 'Official DOFE Source'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        <div className="p-3.5 rounded-xl bg-[#FFF7ED] border border-[#B76A18]/25 text-xs text-[#B76A18]">
          <strong>{lang === 'ne' ? 'अभिलेखको स्थिति:' : 'Data freshness:'}</strong>{' '}
          {lang === 'ne'
            ? 'संकलित अभिलेखमा हालको DOFE खुला/बन्द स्थिति उपलब्ध छैन। आधिकारिक पोर्टलमा पुष्टि गर्नुहोस्।'
            : detail.eligibility?.notice || detail.freshness?.notice || 'Verify current open status on the official DOFE website.'}{' '}
          {detail.retrieved_at && `(${lang === 'ne' ? 'संकलन:' : 'Retrieved:'} ${new Intl.DateTimeFormat(lang === 'ne' ? 'ne-NP' : 'en-NP', { timeZone: 'Asia/Kathmandu', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(detail.retrieved_at))})`}
        </div>

        {user && cases.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E1E8ED]">
            <label className="text-sm font-medium text-[#10263A]">{lang === 'ne' ? 'यो पद आफ्नो केससँग तुलना गर्नुहोस्:' : 'Compare role with case:'}</label>
            <select
              value={selectedCaseId}
              onChange={(e) => setSelectedCaseId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#E1E8ED] bg-white text-sm"
            >
              {cases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            {linkingMsg && <span className="text-sm font-medium text-[#087F83]">{linkingMsg}</span>}
          </div>
        )}
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-bold text-[#10263A]">
          {lang === 'ne' ? 'लटमा उपलब्ध पदहरू' : 'Job Positions in Lot'} #{detail.lot_no} ({detail.jobs?.length || 0})
        </h2>
        {detail.jobs?.map((job) => (
          <div key={job.job_key} className="bg-white rounded-2xl border border-[#E1E8ED] p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#10263A]">{job.skill_name}</h3>
                <p className="text-sm text-[#087F83] font-semibold">
                  {lang === 'ne' ? 'तलब:' : 'Salary:'} {job.salary_text || (lang === 'ne' ? 'उल्लेख छैन' : 'Not listed')} {job.currency || ''}
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  {lang === 'ne' ? 'म्याद:' : 'Deadline:'} {job.deadline_at ? new Intl.DateTimeFormat(lang === 'ne' ? 'ne-NP' : 'en-NP', {
                    timeZone: 'Asia/Kathmandu',
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  }).format(new Date(job.deadline_at)) : (lang === 'ne' ? 'उपलब्ध छैन' : 'Not available')}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleStartVerification(job)}
                  className="px-4 py-2 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold"
                >
                  {lang === 'ne' ? 'यो पद लिएर प्रमाणीकरण सुरु गर्नुहोस्' : 'Start verification with this job'}
                </button>
                <button
                  type="button"
                  onClick={() => handleLinkRole(job.job_key)}
                  className="px-4 py-2 rounded-xl border border-[#E1E8ED] bg-white text-[#087F83] text-sm font-semibold hover:bg-[#EAF7F4]"
                >
                  {lang === 'ne' ? 'अहिलेको केससँग तुलना गर्नुहोस्' : 'Compare with an existing case'}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-[#F7F9FB]">
                <div className="text-[#64748B]">{lang === 'ne' ? 'स्वीकृत पुरुष / महिला' : 'Approved Male / Female'}</div>
                <div className="font-semibold text-[#10263A] mt-0.5">
                  {job.approved_male ?? (lang === 'ne' ? 'उपलब्ध छैन' : 'N/A')} / {job.approved_female ?? (lang === 'ne' ? 'उपलब्ध छैन' : 'N/A')}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#F7F9FB]">
                <div className="text-[#64748B]">{lang === 'ne' ? 'करार अवधि' : 'Contract Period'}</div>
                <div className="font-semibold text-[#10263A] mt-0.5">{job.contract_period || (lang === 'ne' ? 'उल्लेख छैन' : 'Not specified')}</div>
              </div>
              <div className="p-3 rounded-lg bg-[#F7F9FB]">
                <div className="text-[#64748B]">{lang === 'ne' ? 'आवास / खाना' : 'Accommodation / Food'}</div>
                <div className="font-semibold text-[#10263A] mt-0.5">
                  {job.accommodation || (lang === 'ne' ? 'उपलब्ध छैन' : 'N/A')} / {job.food || (lang === 'ne' ? 'उपलब्ध छैन' : 'N/A')}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#F7F9FB]">
                <div className="text-[#64748B]">{lang === 'ne' ? 'सेवा शुल्क विवरण' : 'Service Charge Info'}</div>
                <div className="font-semibold text-[#10263A] mt-0.5">{job.service_charge || (lang === 'ne' ? 'उल्लेख छैन' : 'Not specified')}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
