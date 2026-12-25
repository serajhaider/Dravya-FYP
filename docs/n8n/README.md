# Collecting application deadlines in n8n

**Current implementation** — Use the [December 25 investigation and rollout plan](../dofe-audit/README.md) and [workflow builder](recovery/build_workflow.py). The live collector is unchanged pending approval. The new code uses current advertisements, verifies employer, country, lot, position and source identifiers, and stores separate observations. The original example below is retained as historical documentation. Its identity fields are insufficient for the current API. Do not install it.

## Earlier prototype

The collector is unchanged. The [Code node](confirm-application.js) is a separate, uninstalled adapter. It needs an explicitly labelled application deadline from a matching official advertisement. The sampled [DOFE job detail](https://foreignjob.dofe.gov.np/Home/Detail/13951) lists publication, approval and interview dates. None establishes the last time to apply. The [detail URL for one stored listing ID](https://foreignjob.dofe.gov.np/Home/Detail/12743) did not match the original lot and role during testing. A successful HTTP request alone is insufficient.

## Integration

1. Keep the existing trigger, listing collection, queue, and pre-permission request. Work on one item per original job listing in the listing branch. Preserve the original object as `listing`, including `lotNo`, `lotDetailID`, `skillName`, `deadLine` and `deadLineDate`.
2. Use the job advertisement link from the official listing. If the portal still links the detail ID to the same resource, the HTTP Request node can use `https://foreignjob.dofe.gov.np/Home/Detail/{{ $json.listing.lotDetailID }}` with GET, text response, no credentials and redirects disabled. Keep the final source URL and the time of retrieval. Keep the original listing on a missing or failed response and set `advertisement` to null. Never send worker data. Do not join two independently sorted lists by row position.
3. Map the fields in the table below from that exact response into an object called `advertisement`. Use an HTML extraction node or structured fields supplied by DOFE. The sampled pages lack a confirmed application cutoff, so there is no verified selector for it today. Leave the field absent unless the source explicitly supplies it. Check the live response before configuring extraction. An unmatched document must never inherit its lot number or position from the input listing.
4. Add a Code node in **Run Once for Each Item** mode immediately before the existing listing write. Paste [confirm-application.js](confirm-application.js). It returns the existing item with a new `raw_json` object. It accepts a matched explicit deadline, records a matched closure even with no date, and otherwise leaves the role ineligible. It never writes to a database itself.
5. Map the existing Postgres listing node's `raw_json` parameter to `{{ $json.raw_json }}` for a JSON field or bind `{{ JSON.stringify($json.raw_json) }}` as a JSONB query parameter. Keep the existing listing key and other columns. On conflict preserve the earliest `first_seen_at`, advance `last_seen_at` on a real observation, and replace the JSON only for an observation at least as new. Do not coalesce an older confirmed deadline into missing or conflicting evidence. Keep the original archive, pre-permission `response_json`, and case snapshots intact. No schema change or queue reset is needed.
6. Test the Code node in isolation with the write node disconnected. Check one missing date, one mismatched identity, one cancellation and a confirmed role before enabling writes. Inspect the actual workflow mapping first. Docker was unavailable and no workflow export was present in the project, so this adapter has only been exercised outside n8n.

## Advertisement fields

| Input | Required meaning |
| --- | --- |
| `sourceUrl` | Exact official HTTPS detail URL. Other sources need explicit review and a matching FastAPI allowlist change. |
| `observedAt` | ISO retrieval timestamp with offset, independent of the deadline. |
| `lotNo`, `skillName` | Lot and position observed on the advertisement. Both must match the listing. |
| `label` | Actual source label, one of `Application deadline`, `Apply by`, or `आवेदन दिने अन्तिम मिति`. |
| `applicationDeadline` | Unambiguous Gregorian YYYY-MM-DD or ISO timestamp with an offset. Leave unknown dates and calendar systems unset. A date without a time runs through that Nepal calendar day. |
| `conflict` | Set true if the response contains contradictory application dates or the role mapping is ambiguous. |
| `recruitmentStatus` | Explicit official recruitment state when available. Never copy HTTP or queue state. |

FastAPI reads the adapter output from `public.dofe_lots.raw_json.dravyaApplication`. It also recognizes explicit native application fields on the official listing (`applicationDeadline`, `applicationDeadlineAt`, `application_deadline_at`). The audited dataset contained none of those fields. Do not rename the existing `deadLineDate` to one of them. Conflicting application fields, countdown conflicts and approval-window matches remain ineligible. Neither publication nor interview nor contract dates have a fallback path.
