import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Briefcase, ExternalLink, RefreshCw, Search } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { useDofeRefresh } from '../features/dofe/useDofeRefresh';
import { decodeText } from '../features/dofe/interviewDisplay';
import { InterviewCard, useInterviewDialog } from '../features/dofe/InterviewCard';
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

function formatReferenceDate(value, lang, withTime = true) {
  if (!value) return lang === 'ne' ? 'मिति उपलब्ध छैन' : 'Date unavailable';
  return new Intl.DateTimeFormat(lang === 'ne' ? 'ne-NP' : 'en-NP', {
    timeZone: 'Asia/Kathmandu',
    dateStyle: 'medium',
    ...(withTime ? { timeStyle: new Date(value).getSeconds() ? 'medium' : 'short' } : {}),
  }).format(new Date(value));
}

const quickFilters = {
  valid: ['All Valid Lots', 'म्याद बाँकी रहेका सबै लट'],
  latest: ['Recently Added', 'हालै थपिएका'],
  added_today: ['Added Today', 'आज थपिएका'],
  closing_today: ['Closing Today', 'आज म्याद सकिने'],
  closing_tomorrow: ['Closing Tomorrow', 'भोलि म्याद सकिने'],
};

const interviewFilters = {
  interviews: ['Upcoming Interviews', 'आगामी अन्तर्वार्ता'],
  interviews_recent: ['Recently Added', 'हालै थपिएका'],
  interviews_added_today: ['Added Today', 'आज थपिएका'],
  interviews_today: ['Interviews Today', 'आजका अन्तर्वार्ता'],
  interviews_tomorrow: ['Interviews Tomorrow', 'भोलिका अन्तर्वार्ता'],
};

function Deadline({ at, lang }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const minutes = Math.ceil((Date.parse(at) - now) / 60000);
  if (!(minutes > 0)) return null;
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes / 60);
  const value = days || hours || minutes;
  const unit = days ? 'day' : hours ? 'hour' : 'minute';
  const remaining = lang === 'ne'
    ? `${value.toLocaleString('ne-NP')} ${days ? 'दिन' : hours ? 'घण्टा' : 'मिनेट'} बाँकी`
    : `${value} ${unit}${value === 1 ? '' : 's'} left`;
  return (
    <p className="text-xs leading-relaxed text-slate-600">
      {lang === 'ne' ? 'आवेदन म्याद' : 'Application deadline'} · <time dateTime={at}>{formatReferenceDate(at, lang)}</time>
      <span className="block font-semibold text-[#086467]">{remaining}</span>
    </p>
  );
}

function ReferenceLotCard({ lot, lang }) {
  const ne = lang === 'ne';
  const sameDeadline = lot.jobs.every((job) => job.deadline_at === lot.deadline_at);
  const badge = lot.closing_today ? quickFilters.closing_today : lot.closing_tomorrow
    ? quickFilters.closing_tomorrow : ['Within Deadline', 'म्याद बाँकी'];
  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-[#E1E8ED] bg-white p-5 shadow-sm [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
        <span className="mr-auto rounded-lg bg-[#EAF7F4] px-2.5 py-1 text-[#086467]">{ne ? 'लट' : 'Lot'} #{lot.lot_no}</span>
        {lot.is_new && <span className="rounded-full bg-sky-50 px-2.5 py-1 text-sky-800">{ne ? 'नयाँ' : 'New'}</span>}
        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-800">{badge[ne ? 1 : 0]}</span>
      </div>
      <div>
        <p className="text-sm text-slate-600">{decodeText(lot.country_name)}</p>
        <h2 className="mt-1 font-bold text-[#10263A]">{decodeText(lot.company_name)}</h2>
        {lot.recruitment_agency && <p className="mt-1 text-xs text-slate-600">{ne ? 'भर्ती संस्था' : 'Agency'} · {decodeText(lot.recruitment_agency)}</p>}
      </div>
      <div className="space-y-2">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
          <Briefcase className="h-4 w-4" /> {ne ? 'पदहरू' : 'Job positions'} ({lot.jobs.length})
        </h3>
        {lot.jobs.map((job) => (
          <div key={job.job_key} className="space-y-1 rounded-lg bg-[#F7F9FB] px-3 py-2">
            <div className="flex flex-wrap justify-between gap-1 text-sm">
              <span>{decodeText(job.skill_name)}</span>
              <strong className="text-[#086467]">{decodeText([job.salary_text, job.currency].filter(Boolean).join(' ')) || (ne ? 'तलब उल्लेख छैन' : 'Salary not listed')}</strong>
            </div>
            {!sameDeadline && <Deadline at={job.deadline_at} lang={lang} />}
          </div>
        ))}
      </div>
      {sameDeadline && <Deadline at={lot.deadline_at} lang={lang} />}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-[#E1E8ED] pt-3 text-xs font-semibold">
        <Link className="rounded-lg bg-[#087F83] px-3 py-2.5 text-white hover:bg-[#086467]" to={`/references/${encodeURIComponent(lot.lot_no)}`}>
          {ne ? 'लटको विवरण हेर्नुहोस्' : 'View Lot Details'}
        </Link>
        <a href={lot.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#086467] hover:underline">
          {ne ? 'आधिकारिक DOFE सन्दर्भ' : 'Official DOFE Reference'} <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
    </article>
  );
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
  const requestedPage = Number(searchParams.get('page') || 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const requestedFilter = searchParams.get('quick_filter');
  const quickFilter = Object.hasOwn(quickFilters, requestedFilter) || requestedFilter === 'closing_soon'
    || Object.hasOwn(interviewFilters, requestedFilter) ? requestedFilter : 'interviews';
  const pageSize = searchParams.get('page_size') === '5' ? 5 : 12;
  const interviews = Object.hasOwn(interviewFilters, quickFilter);
  const defaultFilter = interviews ? 'interviews' : 'valid';
  const hasFilters = quickFilter !== defaultFilter || Object.values(filtersFromParams(searchParams)).some(Boolean);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const { open, dialog } = useInterviewDialog(data?.items, lang, {
    loading, error, searchParams, quickFilter, paginated: data?.total > pageSize,
  });
  const reqSeq = useRef(0);
  const displayedQuery = useRef('');
  const refreshAt = [data?.refresh_at, options.refresh_at].filter(Boolean).sort()[0];
  const [retry, refresh] = useDofeRefresh(refreshAt);

  const loadRefs = async (activeFilters, targetPage, signal) => {
    const seq = ++reqSeq.current;
    const params = new URLSearchParams({ page: String(targetPage), page_size: String(pageSize) });
    if (quickFilter !== 'valid') params.set('quick_filter', quickFilter);
    Object.entries(activeFilters).forEach(([k, v]) => {
      const cleaned = k === 'lot_no' ? normalizeNepaliDigits(v).trim() : (v || '').trim();
      if (cleaned) params.set(k, cleaned);
    });
    const query = params.toString();
    // Interview cards discard passed starts locally while their replacement loads.
    if (!data || displayedQuery.current !== query || (!interviews && Date.parse(refreshAt) <= Date.now())) {
      setLoading(true);
      setData(null);
    }
    try {
      const res = await apiRequest(`/references?${query}`, {
        signal,
        cache: 'no-store',
      });
      if (!signal.aborted && seq === reqSeq.current) {
        displayedQuery.current = query;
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
    setOptions(previous => ({ countries: [], roles: [], families: [], interviews_available: previous.interviews_available }));
    apiRequest(interviews ? `/references/options?quick_filter=${quickFilter}` : '/references/options', {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then((response) => {
        if (controller.signal.aborted) return;
        setOptions(response);
        setOptionsError('');
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setOptionsError(lang === 'ne' ? 'देश र कामका सुझाव लोड भएनन्।' : err.message);
        }
      });
    return () => controller.abort();
  }, [lang, optionsRetry, searchParams, retry, interviews, quickFilter]);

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
    setCountryMenuOpen(false);
    setSkillMenuOpen(false);
    const skillTerms = [...new Set([...selectedSkills, skillDraft.trim()].filter(Boolean))];
    Object.entries(filters).forEach(([k, v]) => {
      if (k === 'skill') return;
      const cleaned = k === 'lot_no' ? normalizeNepaliDigits(v).trim() : (v || '').trim();
      if (cleaned) next.set(k, cleaned);
    });
    if (skillTerms.length) next.set('skill', skillTerms.join('|'));
    setSelectedSkills(skillTerms);
    setSkillDraft('');
    setOptionsRetry((value) => value + 1);
    next.set('quick_filter', quickFilter);
    if (pageSize === 5) next.set('page_size', '5');
    next.set('page', '1');
    setSearchParams(next);
  };

  const selectQuickFilter = (value) => {
    const next = new URLSearchParams(searchParams);
    next.set('quick_filter', value);
    next.set('page', '1');
    setSearchParams(next);
    setOptionsRetry((count) => count + 1);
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
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div>
        <h1 id="references-title" tabIndex={-1} className="text-2xl sm:text-3xl font-bold text-[#10263A]">
          {lang === 'ne' ? 'DOFE सन्दर्भ खोज' : 'DOFE Reference Search'}
        </h1>
        <p className="text-sm text-[#64748B] mt-1">
          {interviews
            ? (lang === 'ne'
              ? 'अन्तर्वार्ताको समय नेपाल समयअनुसार हो। अन्तर्वार्ताको मितिले आवेदन खुला रहेको पुष्टि गर्दैन।'
              : 'Interview times are shown in Nepal time. A scheduled interview does not confirm that applications are open.')
            : lang === 'ne'
            ? 'आवेदन म्याद बाँकी भएको पुष्टि भएका पदहरू खोज्नुहोस्। सबै समय नेपाल समयअनुसार देखाइएको छ।'
            : 'Search jobs with confirmed application deadlines. All times are shown in Nepal time.'}
        </p>
      </div>

      <form
        onSubmit={handleSearch}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setCountryMenuOpen(false);
            setSkillMenuOpen(false);
          }
        }}
        className="bg-white rounded-2xl border border-[#E1E8ED] p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 [&_input]:min-w-0 gap-3 shadow-sm"
      >
        <input
          placeholder={lang === 'ne' ? 'लट नम्बर' : 'Lot Number'}
          value={filters.lot_no}
          onChange={(e) => setFilters({ ...filters, lot_no: e.target.value })}
          className="px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] text-sm"
        />
        <div className="relative min-w-0" onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setCountryMenuOpen(false);
        }}>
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
        <div className="relative min-w-0" onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setSkillMenuOpen(false);
        }}>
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
        {Object.entries(interviews ? interviewFilters : quickFilters).map(([value, labels]) => (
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
            {labels[lang === 'ne' ? 1 : 0]}
          </button>
        ))}
        <button type="button" onClick={() => selectQuickFilter(interviews ? 'valid' : 'interviews')}
          className="ml-auto min-h-10 px-2 text-sm font-semibold text-[#086467] underline underline-offset-4">
          {interviews ? (lang === 'ne' ? 'आवेदन म्याद हेर्नुहोस्' : 'View application deadlines')
            : (lang === 'ne' ? 'आगामी अन्तर्वार्ता' : 'Upcoming Interviews')}
        </button>
        {hasFilters && (
          <button type="button" className="min-h-10 px-3 text-sm font-semibold text-[#086467] underline"
            onClick={() => {
              setFilters(filtersFromParams(new URLSearchParams()));
              setSelectedSkills([]);
              setSkillDraft('');
              setSearchParams({ quick_filter: defaultFilter, ...(pageSize === 5 ? { page_size: '5' } : {}) });
            }}>
            {lang === 'ne' ? 'फिल्टर हटाउनुहोस्' : 'Clear filters'}
          </button>
        )}
      </div>

      {quickFilter === 'interviews_recent' && (
        <p className="text-sm text-slate-600">{lang === 'ne' ? 'आज र अघिल्ला छ दिनमा पहिलो पटक भेटिएका लट' : 'Lots first seen today or in the previous six Nepal calendar days.'}</p>
      )}
      {quickFilter === 'closing_soon' && (
        <p className="text-sm text-slate-600">{lang === 'ne' ? 'आज वा भोलि आवेदन म्याद सकिने लट' : 'Showing lots closing today or tomorrow'}</p>
      )}
      {data?.total > 0 && (
        <p role="status" className="text-sm font-semibold text-slate-600">
          {lang === 'ne' ? `जम्मा ${data.total.toLocaleString('ne-NP')} लट` : `${data.total} matching ${data.total === 1 ? 'lot' : 'lots'}`}
        </p>
      )}

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-[#B76A18]/30 bg-[#FFF7ED] p-4 text-sm text-[#9A5A12]" role="alert">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="flex-1">
            <p>{lang === 'ne' ? 'DOFE अभिलेख खोज्न सकिएन।' : error}</p>
            <button type="button" onClick={refresh} className="mt-2 font-semibold underline">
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
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-44 rounded-2xl bg-white border border-[#E1E8ED] animate-pulse" />
          ))}
        </div>
      ) : error ? null : data?.items?.length === 0 ? (
        <section className="rounded-2xl border border-[#E1E8ED] bg-white px-5 py-12 text-center">
          <Search className="mx-auto mb-4 h-10 w-10 rounded-xl bg-[#EAF7F4] p-2.5 text-[#087F83]" />
          <p className="mx-auto max-w-md text-base font-medium leading-relaxed text-[#10263A]" role="status">
            {interviews
              ? (lang === 'ne' ? 'छानिएका फिल्टरसँग मिल्ने आगामी अन्तर्वार्ता छैनन्।' : 'No upcoming interviews match this search.')
              : hasFilters
              ? (lang === 'ne' ? 'छानिएका फिल्टरसँग मिल्ने म्याद बाँकी भएका रोजगारी भेटिएनन्।' : 'No jobs with a confirmed deadline match your filters.')
              : lang === 'ne'
              ? 'अहिले कुनै पनि लटको आवेदन म्याद बाँकी रहेको पुष्टि हुन सकेन। थप जानकारीका लागि आधिकारिक DOFE पोर्टल हेर्नुहोस्।'
              : 'Dravya could not confirm that any application deadlines are still open. Check the official DOFE portal for individual listings.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-sm font-semibold">
            <button type="button" onClick={refresh} className="inline-flex items-center gap-2 rounded-lg bg-[#087F83] px-4 py-2.5 text-white hover:bg-[#086467]">
              <RefreshCw className="h-4 w-4" /> {lang === 'ne' ? 'फेरि जाँच्नुहोस्' : 'Refresh'}
            </button>
            <a href="https://foreignjob.dofe.gov.np/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[#086467] hover:underline">
              {lang === 'ne' ? 'आधिकारिक DOFE पोर्टल' : 'Official DOFE portal'} <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {data?.items?.map((lot) => data.search_type === 'interviews'
            ? <InterviewCard key={lot.lot_no} lot={lot} lang={lang} onOpen={open} skill={searchParams.get('skill') || ''} />
            : <ReferenceLotCard key={lot.lot_no} lot={lot} lang={lang} />)}
        </div>
      )}

      {dialog}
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

  const [revision, refresh] = useDofeRefresh(detail?.refresh_at);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    apiRequest(`/references/${encodeURIComponent(lot)}`, { cache: 'no-store', signal: controller.signal })
      .then((res) => { if (!controller.signal.aborted) setDetail(res); })
      .catch(() => { if (!controller.signal.aborted) setDetail(null); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [lot, revision]);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    apiRequest('/cases', { signal: controller.signal }).then((myCases) => {
      setCases(myCases);
      if (myCases.length > 0) setSelectedCaseId(String(myCases[0].id));
    }).catch(() => setCases([]));
    return () => controller.abort();
  }, [user]);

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
      const current = await apiRequest(`/cases/${selectedCaseId}`, { cache: 'no-store' });
      const previous = current.selected_reference_snapshot?.job_key ?? null;
      if (previous && !window.confirm(lang === 'ne' ? 'पुरानो सन्दर्भ बदल्ने हो?' : 'Replace the saved reference?')) return;
      await apiRequest(`/cases/${selectedCaseId}/reference`, {
        method: 'POST',
        body: JSON.stringify({ lot_no: detail.lot_no, job_key: jobKey, previous_job_key: previous }),
      });
      setLinkingMsg(lang === 'ne' ? 'पद जोडियो। तुलना खुल्दैछ…' : 'Role linked. Opening comparison…');
      setTimeout(() => navigate(`/cases/${selectedCaseId}/comparison`), 700);
    } catch (err) {
      setLinkingMsg(lang === 'ne' ? 'पद जोड्न सकिएन। कृपया फेरि जाँच्नुहोस्।' : err.message);
      if (err.status === 409) refresh();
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
            : 'No current roles could be confirmed for this lot. Please check the official DOFE portal.'}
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
            <h1 className="text-2xl font-bold text-[#10263A] mt-2">{decodeText(detail.company_name) || (lang === 'ne' ? 'रोजगारदाता उल्लेख छैन' : 'Employer not specified')}</h1>
            <p className="text-sm text-[#64748B]">
              {lang === 'ne' ? 'देश:' : 'Country:'} <strong>{decodeText(detail.country_name) || 'N/A'}</strong> • {lang === 'ne' ? 'एजेन्सी:' : 'Agency:'}{' '}
              <strong>{decodeText(detail.recruitment_agency) || 'N/A'}</strong>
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

        {detail.availability_status === 'confirmed_current' && user && cases.length > 0 && (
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
          {lang === 'ne' ? 'लट अभिलेखमा रहेका पदहरू' : 'Job Positions in Reference'} #{detail.lot_no} ({detail.jobs?.length || 0})
        </h2>
        {detail.jobs?.map((job) => (
          <div key={job.job_key} className="bg-white rounded-2xl border border-[#E1E8ED] p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#10263A]">{decodeText(job.skill_name)}</h3>
                <p className="text-sm text-[#087F83] font-semibold">
                  {lang === 'ne' ? 'तलब:' : 'Salary:'} {decodeText(job.salary_text) || (lang === 'ne' ? 'उल्लेख छैन' : 'Not listed')} {decodeText(job.currency) || ''}
                </p>
                <Deadline at={job.deadline_at} lang={lang} />
                {job.source_url && job.source_url !== detail.source_url && (
                  <a className="inline-flex items-center gap-1 text-xs font-semibold text-[#086467]" href={job.source_url} target="_blank" rel="noreferrer">
                    {lang === 'ne' ? 'पदको आधिकारिक विज्ञापन' : 'Official job advertisement'}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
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
                <div className="font-semibold text-[#10263A] mt-0.5">{decodeText(job.contract_period) || (lang === 'ne' ? 'उल्लेख छैन' : 'Not specified')}</div>
              </div>
              <div className="p-3 rounded-lg bg-[#F7F9FB]">
                <div className="text-[#64748B]">{lang === 'ne' ? 'आवास / खाना' : 'Accommodation / Food'}</div>
                <div className="font-semibold text-[#10263A] mt-0.5">
                  {decodeText(job.accommodation) || (lang === 'ne' ? 'उपलब्ध छैन' : 'N/A')} / {decodeText(job.food) || (lang === 'ne' ? 'उपलब्ध छैन' : 'N/A')}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#F7F9FB]">
                <div className="text-[#64748B]">{lang === 'ne' ? 'सेवा शुल्क विवरण' : 'Service Charge Info'}</div>
                <div className="font-semibold text-[#10263A] mt-0.5">{decodeText(job.service_charge) || (lang === 'ne' ? 'उल्लेख छैन' : 'Not specified')}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
