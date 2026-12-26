// Offline test. Uses the same n8n Code node body as the draft and no credentials.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const evaluate = new Function('$input', '$', readFileSync(new URL('./validate.js', import.meta.url), 'utf8'));
const listing = { lotNo: '123456', lotDetailID: 77, skillName: 'Cook', countryName: 'Qatar', companyName: 'Fixture' };
const advertisement = { ...listing, masterLotID: 32, skillID: 21, applicationDeadline: '2026-12-27T16:00:00+05:45' };
const cases = [
  ['confirmed', {}],
  ['closed', { isWithdrawn: true }],
  ['closed', { jobStatus: 'cancelled' }],
  ['closed', { lotStatus: 'closed' }],
  ['conflict', { applicationDeadline: '2026-12-27' }],
  ['conflict', { applicationDeadline: '2026-02-31T12:00:00Z' }],
  ['conflict', { applicationDeadline: '2026-12-27T16:00:00+15:00' }],
  ['conflict', { applicationDeadline: '2026-12-25T11:00:00' }],
  ['conflict', { applicationDeadlineAt: '2026-12-28' }],
  ['mismatch', { companyName: 'Other' }],
  ['mismatch', { countryName: 'UAE' }],
  ['mismatch', { skillName: 'Driver' }],
  ['mismatch', { lotNo: '654321' }],
  ['mismatch', { lotDetailID: 999 }],
  ['mismatch', { masterLotID: null }],
];
const claims = { itemMatching: i => ({json: { listing, lot_detail_id: 77, run_id: 'test-' + i }}) };
const responses = cases.map(([,fields]) => ({json:{success:true,result:[{...advertisement,...fields}]}}));
const {applicationDeadline, ...otherFields} = advertisement;
responses.push({json:{success:true,result:[{...otherFields, deadline:3, deadLineDate:'2029-01-01',
  interviewList:[{interviewEndDate:'2026-12-27'}]}]}}, {json:{error:'timeout'}});
const outcomes = evaluate({all:()=>responses},()=>claims).map(r=>r.json.outcome);
assert.deepEqual(outcomes, [...cases.map(([name])=>name),'missing','failed']);
console.log(outcomes.length + ' advertisement checks passed');
