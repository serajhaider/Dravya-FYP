// Decode as text only. React still escapes the resulting string, including literal tags.
const entities = { amp: '&', quot: '"', apos: "'", nbsp: ' ', lt: '<', gt: '>', ndash: '–', mdash: '—' };

export function decodeText(value) {
  let result = String(value ?? '');
  for (let pass = 0; pass < 3; pass++) {
    const next = result.replace(/&(#(?:x[0-9a-f]+|\d+)|[a-z]+);/gi, (entity, name) => {
      if (name[0] !== '#') return entities[name.toLowerCase()] ?? entity;
      const code = Number(name.slice(1).replace(/^x/i, '0x'));
      return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
        ? String.fromCodePoint(code) : entity;
    });
    if (next === result) break;
    result = next;
  }
  return result.replace(/\s+/g, ' ').trim();
}

export function interviewBoundary(event) {
  return Date.parse(event.starts_at || `${event.date}T00:00:00+05:45`);
}

const key = (...values) => JSON.stringify(values.map(decodeText));
const compare = (a, b) => a.start - b.start || a.location.localeCompare(b.location) || a.key.localeCompare(b.key);

export function groupInterviews(lot, skill = '', now = Date.now()) {
  const groups = new Map();
  const terms = String(skill || '').split(/[|,]/).map(t => decodeText(t).toLowerCase()).filter(Boolean);
  for (const job of lot.jobs) {
    const events = job.interviews.filter(event => interviewBoundary(event) > now);
    if (!events.length) continue;
    const company = decodeText(job.company_name);
    const agency = decodeText(job.recruitment_agency);
    const country = decodeText(job.country_name);
    // DOFE detail IDs identify individual positions. Only a verified common
    // master lot allows sharing across different ads. Legacy responses lack IDs.
    const round = job.master_lot_id ?? job.round_id;
    const groupKey = key(company, agency, country, job.agency_id, round, job.round_id,
      round == null ? job.ad_id : null, !company || !agency || !country ? job.skill_name : null);
    if (!groups.has(groupKey)) groups.set(groupKey, {
      key: groupKey, company, agency, country, round, roles: new Map(), sessions: new Map(),
    });
    const group = groups.get(groupKey);
    const title = decodeText(job.skill_name);
    const roleKey = key(groupKey, title, job.skill_id, job.ad_id, job.listing_id, job.job_key,
      job.salary_text, job.currency);
    if (!group.roles.has(roleKey)) group.roles.set(roleKey, { key: roleKey, title, job });
    for (const event of events) {
      const start = interviewBoundary(event);
      const venue = decodeText(event.venue);
      const municipality = decodeText(event.municipality);
      const district = decodeText(event.district);
      const location = [venue, municipality, district, decodeText(event.address)].filter(Boolean).join(', ');
      const end = event.ends_at || event.end_date;
      const sessionKey = key(start, event.starts_at ? 'timed' : 'day', end, event.end_time,
        venue, municipality, district, event.address, event.round_id, event.ad_id);
      if (!group.sessions.has(sessionKey)) group.sessions.set(sessionKey, {
        key: sessionKey, start, event, location, roles: new Set(), publications: new Map(),
      });
      const session = group.sessions.get(sessionKey);
      session.roles.add(roleKey);
      const publisher = decodeText(event.publisher);
      const dates = event.publication_dates?.length ? event.publication_dates : [event.published_date];
      for (const date of dates) {
        if (!publisher && !date) continue;
        const publicationKey = key(publisher, date);
        if (!session.publications.has(publicationKey)) {
          session.publications.set(publicationKey, { publisher, date, roles: new Set() });
        }
        session.publications.get(publicationKey).roles.add(roleKey);
      }
    }
  }
  const sections = Array.from(groups.values(), g => ({
    ...g, roles: [...g.roles.values()], sessions: [...g.sessions.values()].sort(compare),
  })).sort((a, b) => compare(a.sessions[0], b.sessions[0]));
  if (!sections.length) return null;
  const roles = sections.flatMap(g => g.roles);
  const sessions = sections.flatMap(g => g.sessions).sort(compare);
  const match = roles.find(r => terms.includes(r.title.toLowerCase()))
    || roles.find(r => terms.some(t => r.title.toLowerCase().includes(t)));
  const next = sessions.find(s => !match || s.roles.has(match.key));
  const primary = match || roles.find(r => next.roles.has(r.key));
  const section = sections.find(g => g.roles.includes(primary));
  return { sections, roles, sessions, primary, section, next };
}
