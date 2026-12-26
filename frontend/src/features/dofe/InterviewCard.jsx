import React from 'react';

function showDate(value, ne, timed = false) {
  return new Intl.DateTimeFormat(ne ? 'ne-NP' : 'en-NP', {
    timeZone: 'Asia/Kathmandu', dateStyle: 'medium',
    ...(timed ? { timeStyle: 'short' } : {}),
  }).format(new Date(value));
}

export function InterviewCard({ lot, lang }) {
  const ne = lang === 'ne';
  // Share the venue and time block only for positions with identical schedules.
  const schedules = new Map();
  for (const job of lot.jobs) {
    const key = JSON.stringify([job.company_name, job.country_name, job.recruitment_agency, job.interviews]);
    if (!schedules.has(key)) schedules.set(key, { ...job, titles: [] });
    schedules.get(key).titles.push(job.skill_name);
  }
  return (
    <article className="space-y-3 rounded-2xl border border-[#E1E8ED] bg-white p-5 text-sm text-[#10263A] shadow-sm [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
        <span className="rounded-lg bg-[#EAF7F4] px-2.5 py-1 text-[#086467]">{ne ? 'लट' : 'Lot'} #{lot.lot_no}</span>
        <span className="text-slate-600">{ne ? 'पहिलो पटक भेटिएको' : 'First seen'} · {showDate(lot.first_seen_at, ne)}</span>
      </div>
      {[...schedules.values()].map((job, i) => (
        <section key={i} className="space-y-2">
          <h2 className="font-bold">{job.titles.join(' / ')} · {job.country_name}</h2>
          <p>{job.company_name}</p>
          <p className="text-xs text-slate-600">{ne ? 'संस्था' : 'Agency'} · {job.recruitment_agency}</p>
          {job.interviews.map((event, j) => (
            <div key={j} className="space-y-1 rounded-lg bg-[#F1F7FA] p-3">
              <p className="font-semibold">{ne ? 'अन्तर्वार्ता' : 'Interview'} · <time dateTime={event.starts_at || event.date}>
                {showDate(event.starts_at || event.date, ne, Boolean(event.starts_at))}
              </time>
              {event.end_date && event.end_date !== event.date && <> – {showDate(event.end_date, ne)}</>}
              {!event.starts_at && (ne ? ' · समय खुलाइएको छैन' : ' · Time unspecified')}</p>
              {event.venue && <p>{event.venue}</p>}
              {event.publisher && <p className="text-xs text-slate-600">{event.publisher}</p>}
            </div>
          ))}
        </section>
      ))}
      <p className="border-t border-slate-200 pt-3 text-xs text-amber-900">
        {ne ? 'आवेदन खुला रहेको पुष्टि भएको छैन।' : 'Application availability unconfirmed.'}
      </p>
      <a className="inline-block font-semibold text-[#086467] underline" href="https://foreignjob.dofe.gov.np/Home/Index" target="_blank" rel="noreferrer">
        {ne ? 'DOFE मा जाँच्नुहोस्' : 'Check on DOFE'}
      </a>
    </article>
  );
}
