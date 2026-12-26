import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { InterviewCard } from '../../features/dofe/InterviewCard';

function decodeText(value) {
  if (typeof value !== 'string' || typeof document === 'undefined') return value || '';
  const decoder = document.createElement('textarea');
  let decoded = value;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    decoder.innerHTML = decoded;
    if (decoder.value === decoded) break;
    decoded = decoder.value;
  }
  return decoded;
}

function localDate(value, lang) {
  if (!value) return lang === 'ne' ? 'मिति पुष्टि भएको छैन' : 'Date not verified';
  return new Intl.DateTimeFormat(lang === 'ne' ? 'ne-NP' : 'en-NP', {
    timeZone: 'Asia/Kathmandu',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function ResultCard({ lot, search, lang }) {
  const expired = search.search_type === 'expired';
  const detailsHref = expired
    ? `/ai?archive=expired&lot_no=${encodeURIComponent(lot.lot_no)}`
    : `/references/${encodeURIComponent(lot.lot_no)}`;
  const status = expired
    ? (lang === 'ne' ? 'म्याद सकिएको' : 'Expired')
    : (lang === 'ne' ? 'म्याद बाँकी' : 'Deadline remains');

  return (
    <article className="rounded-xl border border-[#E1E8ED] bg-white p-3.5 text-[#10263A]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="font-bold">{lang === 'ne' ? 'लट' : 'Lot'} #{lot.lot_no}</h4>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
          expired ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-800'
        }`}>
          {status}
        </span>
      </div>
      <dl className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2">
        <div>
          <dt className="inline text-[#64748B]">{lang === 'ne' ? 'देश: ' : 'Country: '}</dt>
          <dd className="inline">{decodeText(lot.country_name) || (lang === 'ne' ? 'उल्लेख छैन' : 'Not listed')}</dd>
        </div>
        <div>
          <dt className="inline text-[#64748B]">{lang === 'ne' ? 'रोजगारदाता: ' : 'Employer: '}</dt>
          <dd className="inline">{decodeText(lot.company_name) || (lang === 'ne' ? 'उल्लेख छैन' : 'Not listed')}</dd>
        </div>
        <div>
          <dt className="inline text-[#64748B]">{lang === 'ne' ? 'पद: ' : 'Role: '}</dt>
          <dd className="inline">
            {lot.jobs?.map((job) => decodeText(job.skill_name)).filter(Boolean).join(', ') || (lang === 'ne' ? 'उल्लेख छैन' : 'Not listed')}
          </dd>
        </div>
        <div>
          <dt className="inline text-[#64748B]">{lang === 'ne' ? 'तलब: ' : 'Salary: '}</dt>
          <dd className="inline">
            {lot.jobs?.map((job) => [job.salary_text, job.currency].filter(Boolean).join(' ')).filter(Boolean).join(', ') || (lang === 'ne' ? 'उल्लेख छैन' : 'Not listed')}
          </dd>
        </div>
        <div>
          <dt className="inline text-[#64748B]">{lang === 'ne' ? 'म्याद: ' : 'Deadline: '}</dt>
          <dd className="inline">{localDate(lot.deadline_at, lang)}</dd>
        </div>
        {search.search_type === 'latest' && (
          <div>
            <dt className="inline text-[#64748B]">{lang === 'ne' ? 'द्रव्यमा थपिएको: ' : 'Added to Dravya: '}</dt>
            <dd className="inline">{localDate(lot.first_seen_at, lang)}</dd>
          </div>
        )}
      </dl>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link
          to={detailsHref}
          className="inline-flex min-h-9 items-center rounded-lg bg-[#087F83] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#086467]"
        >
          {lang === 'ne' ? 'विवरण हेर्नुहोस्' : 'View Details'}
        </Link>
        {lot.source_url && (
          <a
            href={lot.source_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-9 items-center rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs font-semibold text-[#086467]"
          >
            {lang === 'ne' ? 'DOFE स्रोत' : 'DOFE source'}
          </a>
        )}
      </div>
    </article>
  );
}

function interviewBoundary(event) {
  // A date without a start time stops qualifying when its Nepal day begins.
  return Date.parse(event.starts_at || `${event.date}T00:00:00+05:45`);
}

function dayBoundary(search) {
  if (search.filters?.quick_filter === 'interviews') return Infinity;
  // Date-filtered chat answers refer to the Nepal calendar day they were produced.
  const day = search.checked_at?.slice(0, 10);
  return day ? Date.parse(`${day}T00:00:00+05:45`) + 86400000 : Date.parse(search.refresh_at);
}

export function DofeResultList({ search, lang = 'en' }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!search?.items?.length || search.search_type === 'expired') return;
    const deadlines = (search.search_type === 'interviews'
      ? [dayBoundary(search), ...search.items.flatMap(lot => lot.jobs.flatMap(job => job.interviews.map(interviewBoundary)))]
      : search.items.flatMap((lot) => (lot.jobs || []).map((job) => Date.parse(job.deadline_at))))
      .filter((at) => Number.isFinite(at) && at > now);
    if (!deadlines.length) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.min(86400000, Math.max(1, Math.min(...deadlines) - Date.now())));
    const update = () => setNow(Date.now());
    window.addEventListener('focus', update);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', update);
    };
  }, [now, search]);
  if (!search || (
    search.type !== 'dofe_search'
    && search.type !== 'dofe_actions'
    && !search.search_type
  )) return null;
  const results = Array.isArray(search.items) ? search.items : [];
  const interviews = search.search_type === 'interviews';
  const items = search.search_type === 'expired' ? results : results.flatMap((lot) => {
    if (interviews) {
      if (!(dayBoundary(search) > now)) return [];
      const jobs = lot.jobs.flatMap(job => {
        const remaining = job.interviews.filter(event => interviewBoundary(event) > now);
        return remaining.length ? [{ ...job, interviews: remaining }] : [];
      });
      return jobs.length ? [{ ...lot, jobs }] : [];
    }
    if (lot.deadline_status !== 'valid' || search.search_type === 'unknown') return [];
    const jobs = (lot.jobs || []).filter((job) => job.deadline_status === 'valid' && Date.parse(job.deadline_at) > now);
    if (!jobs.length) return [];
    return [{ ...lot, jobs, deadline_at: new Date(Math.min(...jobs.map((job) => Date.parse(job.deadline_at)))) }];
  });
  const actions = Array.isArray(search.actions) ? search.actions : [];

  return (
    <section className="mt-3 w-full space-y-2.5" aria-label={lang === 'ne' ? 'DOFE खोज नतिजा' : 'DOFE search results'}>
      {items.map((lot) => interviews
        ? <InterviewCard key={lot.lot_no} lot={lot} lang={lang} />
        : <ResultCard key={lot.lot_no} lot={lot} search={search} lang={lang} />)}
      {!items.length && search.response_type !== 'count' && search.total > 0 && (
        <p className="text-xs text-[#64748B]">
          {lang === 'ne' ? 'थप नतिजा खोल्न तलको बटन प्रयोग गर्नुहोस्।' : 'Use the action below to open the matching results.'}
        </p>
      )}
      {search.status_note && search.search_type !== 'expired' && (
        <p className="text-[11px] leading-relaxed text-[#64748B]">{search.status_note}</p>
      )}
      {actions.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {actions.map((action) => (
            <Link
              key={`${action.label}:${action.href}`}
              to={action.href}
              className="inline-flex min-h-9 items-center rounded-lg border border-[#0D7A7A] px-3 py-1.5 text-xs font-semibold text-[#086467] hover:bg-[#EAF7F4]"
            >
              {action.label}
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
