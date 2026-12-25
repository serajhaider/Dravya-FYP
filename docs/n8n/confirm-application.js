// n8n Code node, Run Once for Each Item. See README.md for the input mapping.
const { listing, advertisement: ad } = $json;
if (!listing?.lotNo || !listing?.lotDetailID || !listing?.skillName) {
  throw new Error('Missing DOFE listing identity');
}
const normalized = (value) => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const sourceUrl = 'https://foreignjob.dofe.gov.np/Home/Detail/' + listing.lotDetailID;
const matched = Boolean(ad && ad.sourceUrl === sourceUrl
  && String(ad.lotNo) === String(listing.lotNo)
  && normalized(ad.skillName) === normalized(listing.skillName)
  && Number.isFinite(Date.parse(ad.observedAt)));
const deadline = String(ad?.applicationDeadline ?? '').trim();
const explicit = ['application deadline', 'apply by', 'आवेदन दिने अन्तिम मिति'].includes(normalized(ad?.label));
// Date-only deadlines are inclusive in Nepal. Timestamp inputs must include an offset.
// The API rechecks calendar validity, identity, conflicts and closure at request time.
const confirmed = matched && explicit && ad.conflict !== true
  && /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2}))?$/.test(deadline)
  && Number.isFinite(Date.parse(deadline));
const dravyaApplication = {
  lotNo: listing.lotNo,
  lotDetailID: listing.lotDetailID,
  sourceUrl,
  observedAt: matched ? ad.observedAt : null,
  recruitmentStatus: matched ? ad.recruitmentStatus ?? null : null,
  label: confirmed ? ad.label : null,
  confirmed,
  deadline: confirmed ? deadline : null,
};
return { json: { ...$json, raw_json: { ...listing, dravyaApplication } } };
