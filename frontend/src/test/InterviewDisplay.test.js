import { describe, expect, it } from 'vitest';
import { decodeText, groupInterviews } from '../features/dofe/interviewDisplay';

const now = Date.parse('2027-01-04T09:00:00+05:45');
const slot = (venue, hour = 10, extra) => ({
  date: '2027-01-04', starts_at: `2027-01-04T${hour}:00:00+05:45`, venue, ...extra,
});
const role = (skill_name, interviews, extra) => ({
  skill_name, company_name: 'Employer', country_name: 'UAE', recruitment_agency: 'Agency',
  master_lot_id: 1, interviews, ...extra,
});
const group = (jobs, skill) => groupInterviews({ jobs }, skill, now);

describe('Interview presentation', () => {
  it('keeps one role and one eligible start without optional venue or publisher', () => {
    const result = group([role('Painter', [slot(undefined)])]);
    expect(result.sessions).toHaveLength(1);
    expect(result.next.location).toBe('');
    expect(result.roles).toHaveLength(1);
  });

  it('deduplicates reordered schedules without merging official job names or advertisement identities', () => {
    const a = role('Demolish Labor', [slot('A &amp; B'), slot('B')], { ad_id: 11 });
    const b = role('DEMOLITION LABOUR', [slot('B'), slot('  A   & B ')], { ad_id: 12 });
    const result = group([a, b, a]);
    expect(result.sessions).toHaveLength(2);
    expect(result.sessions.every(s => s.roles.size === 2)).toBe(true);
    expect(result.roles.map(r => r.job.ad_id)).toEqual([11, 12]);
  });

  it('preserves partial overlaps, publication ownership and skill-specific preview', () => {
    const jobs = [
      role('Cook', [slot('C'), slot('Hall', 12, { publisher: 'A' })]),
      role('Helper', [slot('Hall', 12, { publisher: 'B' }), slot('Park', 14)]),
    ];
    const result = group(jobs, 'helper');
    expect(result.primary.title).toBe('Helper');
    expect(result.next.location).toBe('Hall');
    expect(result.next.publications.size).toBe(2);
    expect(result.sessions.map(s => s.roles.size)).toEqual([1, 2, 1]);
    expect(result.sessions[0].roles.has(result.primary.key)).toBe(false);
  });

  it('keeps different venues, municipalities, districts, end dates and end times distinct', () => {
    const fields = [{}, { municipality: 'City' }, { district: 'East' }, { end_date: '2027-01-06' },
      { end_time: '13:00' }, { ends_at: '2027-01-06T12:00:00+05:45' }];
    expect(group([role('Worker', fields.map(o => slot('Hall', 10, o)))]).sessions).toHaveLength(fields.length);
  });

  it('filters started and untimed same-day events, then orders future days chronologically', () => {
    const job = role('Cook', [{ date: '2027-01-06' }, { date: '2027-01-04' },
      slot('Started', '09'), slot('Later today', 13), slot('Next', 11)]);
    expect(group([job]).sessions.map(s => s.location)).toEqual(['Next', 'Later today', '']);
    expect(groupInterviews({ jobs: [job] }, '', Date.parse('2027-01-06T00:00:00+05:45'))).toBeNull();
  });

  it('keeps separate employers, agencies, recruitment rounds and unverified ad identities apart', () => {
    const jobs = [{}, { company_name: 'Other' }, { recruitment_agency: 'Other' },
      { master_lot_id: 2 }, { master_lot_id: null, ad_id: 1 }, { master_lot_id: null, ad_id: 2 }]
      .map(o => role('Painter', [slot('Office')], o));
    expect(group(jobs).sections).toHaveLength(6);
    expect(group(jobs).sessions).toHaveLength(6);
  });

  it('decodes nested and numeric entities into plain text, including untrusted markup', () => {
    expect(decodeText('S&amp;amp;S&nbsp;&quot;x&#39; &#x26; &lt;img&gt;')).toBe('S&S "x\' & <img>');
  });

  it('retains every mapping for 20 positions with 50 shared sessions and long names', () => {
    const events = Array.from({ length: 50 }, (_, i) => slot('Address ' + i));
    const result = group(Array.from({ length: 20 }, (_, i) => role('Position ' + i, events, {
      company_name: 'Employer'.repeat(60), recruitment_agency: 'Agency'.repeat(50), ad_id: i + 1,
    })));
    expect(result.roles).toHaveLength(20);
    expect(result.sessions).toHaveLength(50);
    expect(result.sessions.every(s => s.roles.size === 20)).toBe(true);
  });
});
