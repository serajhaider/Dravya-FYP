import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronRight, ExternalLink, MapPin, X } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { translations } from '../../i18n/translations';
import { decodeText, groupInterviews } from './interviewDisplay';

const portal = 'https://foreignjob.dofe.gov.np/Home/Index';
const locale = lang => lang === 'ne' ? 'ne-NP' : 'en-NP';
const count = (value, lang) => value.toLocaleString(locale(lang));

function date(value, lang, timed = false) {
  if (!value || !Number.isFinite(Date.parse(value))) return '';
  return new Intl.DateTimeFormat(locale(lang), {
    timeZone: 'Asia/Kathmandu', dateStyle: 'medium', ...(timed && { timeStyle: 'short' }),
  }).format(new Date(value));
}

function Start({ event, lang }) {
  return <time dateTime={event.starts_at || event.date}>
    {date(event.starts_at || event.date, lang, Boolean(event.starts_at))}
    {!event.starts_at && ' · ' + translations[lang].interview.timeUnknown}
  </time>;
}

function Official({ t }) {
  return <a href={portal} target="_blank" rel="noreferrer"
    className="inline-flex min-h-10 items-center justify-center gap-1.5 font-semibold text-[#086467] hover:underline">
    {t.official}<ExternalLink size={15} aria-hidden />
  </a>;
}

function LotHeading({ lot, lang }) {
  const t = translations[lang].interview;
  return <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
    <span className="rounded-lg bg-mint px-2.5 py-1 font-bold text-[#086467]">{t.lot} #{lot.lot_no}</span>
    <span className="text-[13px] text-slate-600">{t.first} · {date(lot.first_seen_at, lang)}</span>
  </div>;
}

export function InterviewCard({ lot, lang, skill, onOpen }) {
  const t = translations[lang].interview;
  const model = groupInterviews(lot, skill);
  if (!model) return null;
  const { primary, section, next, roles, sessions } = model;
  return (
    <article className="flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-white p-4 text-sm text-navy shadow-sm [overflow-wrap:anywhere] sm:p-5">
      <LotHeading lot={lot} lang={lang} />
      <div>
        <h2 className="line-clamp-2 text-base font-bold leading-snug">{primary.title || t.missing}</h2>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          {section.country && <span className="font-medium text-slate-600">{section.country}</span>}
          {roles.length > 1 && <span className="font-semibold text-[#086467]">
            +{count(roles.length - 1, lang)} {roles.length === 2 ? t.extraPosition : t.extraPositions}
          </span>}
        </div>
      </div>
      <div className="mb-auto">
        <p className="line-clamp-2 font-semibold">{section.company || t.missing}</p>
        <p className="mt-1 line-clamp-2 text-slate-600">{t.agency} · {section.agency || t.missing}</p>
      </div>
      <div className="space-y-1 rounded-xl bg-[#F1F7F8] px-3 py-2.5">
        <p className="flex items-center gap-2 font-semibold text-[#086467]">
          <CalendarDays size={16} aria-hidden />{t.next}
        </p>
        <p className="font-bold"><Start event={next.event} lang={lang} /></p>
        <div className="flex items-start gap-1.5 text-slate-700">
          <MapPin className="mt-0.5 shrink-0" size={15} aria-hidden />
          <span className="line-clamp-2">{next.location || t.venueUnknown}</span>
        </div>
        {sessions.length > 1 && <p className="font-semibold text-[#086467]">
          +{count(sessions.length - 1, lang)} {sessions.length === 2 ? t.extraInterview : t.extraInterviews}
        </p>}
      </div>
      <p className="text-[13px] text-amber-900">{t.unconfirmed}</p>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <button type="button" aria-haspopup="dialog" onClick={e => onOpen(lot.lot_no, e.currentTarget)}
          className="inline-flex min-h-10 items-center gap-1 rounded-lg bg-teal px-3 font-semibold text-white hover:bg-teal-dark">
          {t.more}<ChevronRight size={16} aria-hidden />
        </button>
        <Official t={t} />
      </div>
    </article>
  );
}

function endLabel(event, lang) {
  if (event.ends_at) return date(event.ends_at, lang, true);
  const day = event.end_date !== event.date || event.end_time ? date(event.end_date, lang) : '';
  return [day, decodeText(event.end_time)].filter(Boolean).join(' ');
}

function Schedule({ group, lang }) {
  const t = translations[lang].interview;
  const [selected, setSelected] = useState('');
  const active = group.roles.some(r => r.key === selected) ? selected : '';
  const slots = new Map();
  const sources = new Map();
  for (const s of group.sessions) {
    if (active && !s.roles.has(active)) continue;
    const key = [s.start, Boolean(s.event.starts_at)].join('/');
    if (!slots.has(key)) slots.set(key, []);
    slots.get(key).push(s);
    for (const [id, source] of s.publications) {
      if (!sources.has(id)) sources.set(id, { ...source, number: sources.size + 1 });
    }
  }
  const roleName = role => role.job.ad_id && group.roles.some(r => r !== role && r.title === role.title)
    ? role.title + ' (' + t.ad + ' #' + role.job.ad_id + ')' : role.title;
  const rolesFor = keys => group.roles.filter(r => keys.has(r.key)).map(roleName).join(', ');
  const common = group.sessions.every(s => s.roles.size === group.roles.length);
  const sharedPublication = sources.size === 1 && group.sessions.every(s => s.publications.size === 1
    && [...s.publications.values()][0].roles.size === s.roles.size);
  return <>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-base font-bold">{t.schedule}</h3>
      {group.roles.length > 1 && <select aria-label={t.filter} value={active}
        onChange={e => setSelected(e.target.value)}
        className="max-w-full rounded-lg border border-slate-300 bg-white px-2 py-2 sm:max-w-[55%]">
        <option value="">{t.allRoles}</option>
        {group.roles.map(r => <option key={r.key} value={r.key}>{roleName(r)}</option>)}
      </select>}
    </div>
    {common && <p className="text-slate-600">{t.all}</p>}
    {[...slots].map(([key, sessions]) => {
      const end = endLabel(sessions[0].event, lang);
      const sameEnd = sessions.every(s => endLabel(s.event, lang) === end);
      return <section key={key} className="overflow-hidden rounded-xl border border-line">
        <h4 className="bg-[#EFF7F7] px-3 py-2 font-bold text-[#086467]">
          <Start event={sessions[0].event} lang={lang} />
          {sameEnd && end && <span className="font-medium"> – {end}</span>}
        </h4>
        <ul className="divide-y divide-line px-3">
          {sessions.map(s => <li key={s.key} className="flex items-start gap-2 py-2.5">
            <MapPin size={16} className="mt-0.5 shrink-0 text-teal" aria-hidden />
            <div>
              <p>{s.location || t.venueUnknown}</p>
              {!sameEnd && endLabel(s.event, lang) && <p>{t.until} · {endLabel(s.event, lang)}</p>}
              {!common && <p className="text-slate-600">{s.roles.size === group.roles.length
                ? t.all : t.applies + ' · ' + rolesFor(s.roles)}</p>}
              {!sharedPublication && [...s.publications].map(([id, pub]) => <p key={id} className="text-slate-600">
                {t.source} {count(sources.get(id).number, lang)}
                {pub.roles.size !== s.roles.size && ' · ' + rolesFor(pub.roles)}
              </p>)}
            </div>
          </li>)}
        </ul>
      </section>;
    })}
    {sources.size > 0 && <div>
      <h3 className="mb-1 font-bold">{t.publication}</h3>
      {[...sources].map(([id, source]) => <p key={id} className="text-slate-600">
        {!sharedPublication && count(source.number, lang) + '. '}
        {[source.publisher, date(source.date, lang)].filter(Boolean).join(' · ')}
      </p>)}
    </div>}
  </>;
}

function Listing({ group, lang }) {
  const t = translations[lang].interview;
  return <section className="space-y-3 border-b border-line pb-5 last:border-none">
    <dl className="grid gap-2 sm:grid-cols-2">
      {[[t.employer, group.company], [t.agency, group.agency], [t.country, group.country], [t.round, group.round]]
        .map(([label, value]) => value && <div key={label}>
          <dt className="text-slate-600">{label}</dt><dd className="font-semibold">{value}</dd>
        </div>)}
    </dl>
    <h3 className="text-base font-bold">{t.positions} ({count(group.roles.length, lang)})</h3>
    <ul className="divide-y divide-line rounded-xl bg-canvas px-3">
      {group.roles.map(({ job, key, title }) => <li key={key} className="py-2.5">
        <div className="flex flex-wrap justify-between gap-x-3 font-semibold">
          <span>{title || t.missing}</span>
          {job.salary_text && <span className="text-[#086467]">{decodeText(job.salary_text)} {decodeText(job.currency)}</span>}
        </div>
        <div className="flex flex-wrap gap-x-3 text-[13px] text-slate-600">
          {job.ad_id && <span>{t.ad} #{job.ad_id}</span>}
          {[[t.contract, job.contract_period_years], [t.accommodation, job.accommodation], [t.food, job.food_facility]]
            .map(([label, value]) => value && <span key={label}>{label} · {decodeText(value)}</span>)}
        </div>
      </li>)}
    </ul>
    <Schedule group={group} lang={lang} />
  </section>;
}

// Keep selection outside the paginated grid so revalidation never unmounts
// the dialog or resets an unchanged role selector.
export function useInterviewDialog(lots, lang, { loading, error, searchParams, quickFilter, paginated } = {}) {
  const [selection, setSelection] = useState(null);
  const [extra, setExtra] = useState(null);
  const current = lots?.find(lot => lot.lot_no === selection?.id);
  // A skill search returns just the matching jobs. Fetch the remaining positions
  // only on demand. A poll may also push the selected lot onto a different page.
  const expandSkill = current && searchParams?.get('skill');
  const lookup = selection && !error && !loading && (expandSkill || (!current && paginated));
  useEffect(() => {
    if (!lookup) return;
    const params = new URLSearchParams(searchParams);
    params.set('quick_filter', quickFilter);
    params.set('lot_no', selection.id);
    params.delete('page');
    if (expandSkill) params.delete('skill');
    const controller = new AbortController();
    apiRequest('/references?' + params, { signal: controller.signal, cache: 'no-store' })
      .then(data => {
        if (!controller.signal.aborted) setExtra({ selection, lots, lot: data.items.find(l => l.lot_no === selection.id) });
      })
      .catch(() => {
        if (!controller.signal.aborted) setExtra({ selection, lots, failed: true });
      });
    return () => controller.abort();
  }, [selection, lookup, lots, searchParams, quickFilter, expandSkill]);
  const result = lookup && extra?.selection === selection && extra.lots === lots ? extra : null;
  return {
    open: (id, trigger) => setSelection({ id, trigger }),
    dialog: selection && <InterviewDialog selection={selection} lot={result?.lot || current} lang={lang}
      loading={loading || (lookup && !result)} error={error || result?.failed}
      close={() => { setSelection(null); setExtra(null); }} />,
  };
}

function InterviewDialog({ selection, lot, lang, loading, error, close }) {
  const t = translations[lang].interview;
  const ref = useRef(null);
  const label = useId();
  const model = lot && groupInterviews(lot);
  useLayoutEffect(() => {
    const dialog = ref.current;
    const { overflow } = document.body.style;
    const { scrollX, scrollY } = window;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      const target = selection.trigger.isConnected ? selection.trigger : document.getElementById('references-title');
      target?.focus({ preventScroll: true });
      window.scrollTo({ left: scrollX, top: scrollY, behavior: 'instant' });
    };
  }, [selection]);

  return <dialog ref={ref} aria-labelledby={label} onCancel={e => { e.preventDefault(); close(); }}
    className="m-auto w-[min(45rem,94vw)] max-w-none overflow-hidden rounded-2xl bg-white p-0 text-sm text-navy shadow-2xl backdrop:bg-navy/55 [overflow-wrap:anywhere]">
    <div className="flex max-h-[90dvh] flex-col">
      <header className="flex items-start justify-between gap-3 border-b border-line p-4 sm:px-6">
        <div className="min-w-0">
          <h2 id={label} className="text-lg font-bold">{t.lot} #{selection.id}</h2>
          <p className="text-slate-600">{lot && t.first + ' · ' + date(lot.first_seen_at, lang) + ' · '}{t.nepal}</p>
        </div>
        <button type="button" aria-label={t.close} onClick={close} className="rounded-lg bg-canvas p-2.5 hover:bg-mint">
          <X size={20} aria-hidden />
        </button>
      </header>
      <div tabIndex={0} className="min-h-0 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-6">
        {model ? model.sections.map(group => <Listing key={group.key} group={group} lang={lang} />)
          : <p role="status">{loading ? t.loading : error ? t.error : t.unavailable}</p>}
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 sm:px-6">
        <p className="text-[13px] text-amber-900">{t.unconfirmed}</p>
        <button type="button" onClick={close} className="text-teal font-semibold">{lang === 'ne' ? 'थोरै देखाउनुहोस्' : 'Show Less'}</button>
        <Official t={t} />
      </footer>
    </div>
  </dialog>;
}
