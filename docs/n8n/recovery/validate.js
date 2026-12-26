// n8n Code node, Run Once for All Items. Each response must be linked to its request.
const norm = v => String(v ?? '').replace(/&amp;/gi, '&').trim().toLowerCase().replace(/\s+/g, ' ');
function classify(listing, response, observedAt) {
  if (response?.success !== true || !Array.isArray(response.result)) return { outcome: 'failed' };
  const matches = response.result.filter(ad => ['lotNo', 'companyName', 'countryName', 'skillName']
    .every(k => norm(listing[k]) && norm(listing[k]) === norm(ad?.[k]))
    && /^\d+$/.test(String(ad.masterLotID)) && Number(ad.masterLotID) > 0
    && /^\d+$/.test(String(ad.skillID)) && Number(ad.skillID) > 0
    && (ad.lotDetailID == null || String(ad.lotDetailID) === String(listing.lotDetailID)));
  if (matches.length !== 1) return { outcome: 'mismatch' };
  const ad = matches[0];
  const fields = ['applicationDeadline','applicationDeadlineAt','application_deadline_at'];
  const sourceFields = fields.filter(k => k in ad);
  const values = sourceFields.map(k => ad[k]);
  const statuses = [ad.recruitmentStatus,ad.applicationStatus,ad.jobStatus,ad.lotStatus].map(norm);
  const closed = statuses.some(s => ['closed','cancelled','canceled','withdrawn','inactive','rejected','expired','बन्द','रद्द','फिर्ता'].includes(s))
    || [ad.isClosed,ad.isCancelled,ad.isCanceled,ad.isWithdrawn].some(v=>['true','1'].includes(norm(v)))
    || ['false','0'].includes(norm(ad.isOpen));
  const deadline = values[0];
  const valid = typeof deadline === 'string' && values.every(v => v === deadline)
    && /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?:Z|[+-](?:0\d|1[0-3]):[0-5]\d|[+-]14:00)$/.test(deadline)
    && Number.isFinite(Date.parse(deadline))
    && new Date(deadline.slice(0,10)).toISOString().slice(0,10) === deadline.slice(0,10);
  const conflict = ad.conflict === true || (values.length && !valid);
  const outcome = closed ? 'closed' : conflict ? 'conflict' : valid ? 'confirmed' : 'missing';
  const evidence = {
    lotNo: ad.lotNo, lotDetailID: listing.lotDetailID, skillName: ad.skillName,
    companyName: ad.companyName, countryName: ad.countryName, skillID: ad.skillID,
    masterLotID: ad.masterLotID, approvedDate: ad.approvedDate ?? null,
    sourceUrl: 'https://foreignjob.dofe.gov.np/Home/Detail/' + listing.lotDetailID,
    observedAt, recruitmentStatus: closed ? 'closed' : null, lotStatus: ad.lotStatus ?? null,
    label: valid ? 'Application deadline' : null, confirmed: outcome === 'confirmed',
    deadline: valid ? deadline : null, sourceFields, values, conflict: Boolean(conflict),
  };
  return { outcome, evidence };
}
return $input.all().map((item, index) => {
  const { listing, observed_at, lot_detail_id, run_id } = $('Claim advertisement checks').itemMatching(index).json;
  return { json: { observed_at, lot_detail_id, run_id, ...classify(listing, item.json, new Date().toISOString()) } };
});
