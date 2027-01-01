import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useI18n } from '../context/I18nContext';
import { StatusBadge } from './StatusBadge';

const button =
  'rounded-lg border border-teal/30 bg-white px-3 py-2 text-xs font-semibold text-teal disabled:opacity-50';

export function SourceNote({ data }) {
  const { lang } = useI18n();
  const ne = lang === 'ne';
  const notes = {
    empty: ne
      ? 'सुरु गर्न अफर पत्र वा करारपत्र अपलोड गर्नुहोस्।'
      : 'Upload an offer letter or employment contract to begin.',
    supporting: ne
      ? 'सहायक कागजात सुरक्षित छ। तुलना गर्न अफर वा करारपत्र थप्नुहोस्।'
      : 'Supporting documents are saved. Add an offer or contract to compare terms.',
    offer_only: ne
      ? 'अफर पत्र तयार छ। तुलना गर्न DOFE सन्दर्भ जोड्नुहोस् वा करारपत्र थप्नुहोस्।'
      : 'Your offer letter has been processed. Link a DOFE record or upload your employment contract to compare terms.',
    contract_only: ne
      ? 'करारपत्र तयार छ। तुलना गर्न DOFE सन्दर्भ जोड्नुहोस् वा अफर पत्र थप्नुहोस्।'
      : 'Your contract has been processed. Link a DOFE record or upload your offer letter to compare terms.',
    processing: ne ? 'कागजातबाट विवरण निकालिँदै छ।' : 'Extracting document information…',
    review: ne ? 'मूल कागजातसँग विवरण जाँच्नुहोस्।' : 'Check the extraction against the original before comparing.',
  };
  const message = data?.requires_recalculation
    ? ne
      ? 'पुरानो नतिजा अद्यावधिक गर्न फेरि तुलना गर्नुहोस्।'
      : 'Recalculate this saved case to update its earlier results.'
    : notes[data?.mode];
  return message ? (
    <p role="status" className="rounded-xl bg-[#EAF7F4] p-4 text-sm text-[#086467]">
      {message}
    </p>
  ) : null;
}

export function Listing({ role }) {
  const { lang } = useI18n();
  return (
    <div className="rounded-xl border border-line bg-white p-3 text-sm">
      <strong>
        {role.skill_name} · {role.country_name}
      </strong>
      <p>
        {role.company_name} · {role.agency || '—'}
      </p>
      <p>
        {role.salary_text ?? '—'} {role.currency} · {role.retrieved_at?.slice(0, 10)}
      </p>
      <p className="text-xs text-amber-800">
        {lang === 'ne'
          ? 'अभिलेख भेटियो। पहिचान पुष्टि गर्न प्रमाण अपुग छ।'
          : 'Stored listing only. Identity evidence is incomplete.'}
      </p>
    </div>
  );
}

export function LotReview({ caseId, revision = '' }) {
  return <LotPanel key={caseId + ':' + revision} caseId={caseId} />;
}

function LotPanel({ caseId }) {
  const { t, lang } = useI18n();
  const ne = lang === 'ne';
  const [data, setData] = useState(null);
  const [refresh, reload] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, edit] = useState(null);
  const [choice, choose] = useState(null);
  const [all, showAll] = useState(false);
  const navigate = useNavigate();
  const path = '/cases/' + caseId;
  const url = path + '/lot-review';
  useEffect(() => {
    const controller = new AbortController();
    let timer;
    let attempts = 0;
    let loading = false;
    const pending = ['clear', 'incomplete', 'partial', 'unknown', 'unavailable', 'conflict'];
    async function load() {
      if (document.visibilityState === 'hidden' || loading) return;
      loading = true;
      try {
        const info = await apiRequest(url, { signal: controller.signal, cache: 'no-store' });
        if (controller.signal.aborted) return;
        setData(info);
        choose(info.suggested || null);
        setError('');
        if (info.status === 'processing') timer = setTimeout(load, 1500);
        else if (info.lot_no && pending.includes(info.status) && attempts++ < 5) {
          timer = setTimeout(load, 10000 * attempts);
        }
      } catch (err) {
        if (!controller.signal.aborted) setError(ne ? (err.status === 409 ? 'प्रमाण फेरिएको वा बाझिएको छ। मूल कागजात जाँचेर फेरि खोज्नुहोस्।' : 'अभिलेख जाँच्न सकिएन। फेरि प्रयास गर्नुहोस्।') : err.message);
      } finally { loading = false; }
    }
    const visible = () => {
      if (document.visibilityState === 'visible' && !controller.signal.aborted) {
        clearTimeout(timer);
        attempts = 0;
        load();
      }
    };
    document.addEventListener('visibilitychange', visible);
    load();
    return () => {
      document.removeEventListener('visibilitychange', visible);
      controller.abort();
      clearTimeout(timer);
    };
  }, [url, refresh]);

  async function change(endpoint, method = 'POST', body) {
    setBusy(true);
    setError('');
    try {
      await apiRequest(endpoint, { method, body: body && JSON.stringify(body) });
      setData(null);
      edit(null);
      reload((x) => x + 1);
    } catch (err) {
      setError(ne ? (err.status === 409 ? 'प्रमाण फेरिएको वा बाझिएको छ। मूल कागजात जाँचेर फेरि खोज्नुहोस्।' : 'अभिलेख जाँच्न सकिएन। फेरि प्रयास गर्नुहोस्।') : err.message);
    } finally {
      setBusy(false);
    }
  }

  const messages = {
    none: ne ? 'स्पष्ट लट नम्बर भेटिएन।' : 'No clear lot number detected.',
    uncertain: ne
      ? 'अङ्क स्पष्ट छैनन्। मूल कागजात जाँच्नुहोस्।'
      : 'Unclear lot number. Check the digits against the original.',
    multiple: ne
      ? 'एकभन्दा बढी लट छन्। सही नम्बर छान्नुहोस्।'
      : 'Several lots detected. Check and enter the correct number.',
    conflict: ne
      ? 'विवरण बाझियो। मूल प्रमाण जाँच्नुहोस्।'
      : 'Conflicting lot or identity evidence. Review the originals.',
    unknown: ne
      ? 'यो लट अभिलेखमा भेटिएन। नम्बर जाँच्नुहोस् वा DOFE बिना जारी राख्नुहोस्।'
      : 'We could not find this lot number in our stored DOFE records. Check it or continue without a reference.',
    unavailable: ne
      ? 'DOFE सेवा अहिले उपलब्ध छैन। फेरि प्रयास गर्नुहोस्।'
      : 'Stored DOFE records are temporarily unavailable. Your extraction is saved.',
    incomplete: ne ? 'अभिलेख भेटियो, प्रमाण अपुग छ।' : 'Listing found with incomplete evidence.',
    ok: ne ? 'DOFE सन्दर्भ भेटियो' : 'DOFE reference found',
    partial: ne ? 'केही पदको प्रमाण अपुग छ।' : 'Some roles have incomplete evidence.',
    skipped: ne ? 'सन्दर्भ खोज रोकियो।' : 'Reference search skipped.',
    clear: ne ? 'लट नम्बर भेटियो।' : 'Lot number detected.',
  };
  if (!data) return error ? <p role="alert">{error}</p> : null;
  if (!data.sources.length && !data.lot_no) return null;
  if (data.status === 'processing') return <SourceNote data={{ mode: 'processing' }} />;
  const jobs = data.jobs || [];
  const selected = jobs.find((j) => j.job_key === choice);
  const status =
    data.linked && !data.conflict && ['ok', 'none', 'skipped'].includes(data.status)
      ? ne
        ? 'जोडिएको सन्दर्भ'
        : 'Confirmed reference'
      : messages[data.status];
  return (
    <section className="space-y-3 rounded-2xl border border-teal/25 bg-[#F0F9F7] p-4 text-sm text-navy [overflow-wrap:anywhere]">
      <h2 className="font-bold text-base">
        {status} {data.lot_no && ' · #' + data.lot_no}
      </h2>
      {data.unchecked && <p>{ne ? 'अभिलेख सङ्कलित छ। पहिचान जाँच बाँकी छ।' : 'Listing collected. Identity checks are pending.'}</p>}
      {data.lot_no && <p className="text-xs">{ne ? 'स्रोत · स्थानीय DOFE अभिलेख। आवेदन खुला भएको पुष्टि छैन।' : 'Source · Stored DOFE records. Application availability is unconfirmed.'}</p>}
      {data.lot_no && jobs.length > 0 && (
        <p className="text-xs text-slate-600">
          {ne
            ? 'लट नम्बर जाँचियो · स्थानीय अभिलेख खोजियो · तुलना गर्न मिल्ने पद'
            : 'Lot checked · Stored records searched · Roles ready for review'}{' '}
          ({jobs.length})
        </p>
      )}
      {data.agency_conflict && (
        <p role="alert" className="font-semibold text-amber-900">
          {ne
            ? 'कागजात र सन्दर्भमा म्यानपावर संस्था फरक छ।'
            : 'The agency in the document differs from the saved reference.'}
        </p>
      )}
      {data.linked && (
        <p>
          #{data.linked.lot_no} · {data.linked.skill_name} · {data.linked.company_name}
        </p>
      )}
      {data.conflict && (
        <p role="alert" className="font-semibold text-amber-900">
          {ne
            ? 'कागजात र केसको लट फरक छन्। पुरानो छनोट सुरक्षित छ।'
            : 'The detected lot differs from the saved lot. Your selection has not changed.'}
        </p>
      )}
      {data.sources.map((source) => (
        <div key={source.document_id} className="flex flex-wrap items-center gap-2">
          <strong>
            {source.document_type === 'contract'
              ? ne
                ? 'करारपत्र'
                : 'Contract'
              : ne
                ? 'अफर पत्र'
                : 'Offer letter'}
          </strong>
          {source.hits.length > 0 && (
            <details className="text-xs">
              <summary className="cursor-pointer text-teal">
                {ne ? 'पृष्ठ' : 'Page'} {source.hits[0].page ?? '—'} · {source.hits[0].original} ·{' '}
                {ne ? 'प्रमाण' : 'Evidence'} ({source.hits.length})
              </summary>
              {source.hits.map((hit, i) => (
                <p key={i}>
                  {hit.method} · {hit.page ?? '—'} · {hit.excerpt} ·{' '}
                  {hit.reliability === 'uncertain' ? (ne ? 'अस्पष्ट' : 'Uncertain') : ne ? 'लेबलसहित' : 'Labelled'}
                </p>
              ))}
            </details>
          )}
          {source.corrected !== null && (
            <span>
              {ne ? 'समीक्षा' : 'Reviewed'} · {source.corrected || '—'}
            </span>
          )}
          {source.condition_id && (
            <button
              className={button}
              onClick={() => edit({ id: source.condition_id, value: source.number || '' })}
            >
              {ne ? 'लट नम्बर सच्याउनुहोस्' : 'Edit Lot Number'}
            </button>
          )}
          {editing && editing.id === source.condition_id && (
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                change('/extraction-conditions/' + editing.id, 'PATCH', {
                  review_status: 'edited',
                  user_reviewed_value: editing.value,
                });
              }}
            >
              <input
                aria-label={ne ? 'लट नम्बर' : 'Lot number'}
                className="w-32 rounded-lg border p-2"
                inputMode="numeric"
                pattern="[0-9०-९]{6}"
                value={editing.value}
                onChange={(e) => edit({ ...editing, value: e.target.value })}
              />
              <button className={button} disabled={busy}>
                {ne ? 'सुरक्षित गर्नुहोस्' : 'Save correction'}
              </button>
              <button className={button} type="button" onClick={() => edit(null)}>
                {ne ? 'रद्द' : 'Cancel'}
              </button>
            </form>
          )}
        </div>
      ))}
      {jobs.length > 0 && (
        <>
          <p className="text-xs">
            {ne
              ? 'पहिचान मिलेको ऐतिहासिक अभिलेख। आवेदन खुला भएको पुष्टि छैन।'
              : 'Historical roles with matching identity evidence.'}
          </p>
          {!choice && <p>{ne ? 'सही पद छान्नुहोस्।' : 'Select the correct role before confirming.'}</p>}
          <div className="grid gap-2 sm:grid-cols-2">
            {jobs.slice(0, all ? jobs.length : 4).map((job) => (
              <button
                key={job.job_key}
                aria-pressed={choice === job.job_key}
                onClick={() => choose(job.job_key)}
                className="min-w-0 rounded-xl border border-line bg-white p-3 text-left aria-pressed:border-teal aria-pressed:ring-1 aria-pressed:ring-teal"
              >
                <strong>
                  {job.skill_name} · {job.country_name}
                </strong>
                {job.job_key === data.suggested && (
                  <span className="ml-2 text-xs text-teal">{ne ? 'सुझाव' : 'Suggested'}</span>
                )}
                <p>
                  {job.company_name} · {job.agency}
                </p>
                <p className="text-xs text-slate-600">
                  {job.salary_text ?? '—'} {job.currency} · {job.retrieved_at?.slice(0, 10)} ·{' '}
                  {ne ? 'विज्ञापन' : 'Ad'} #{job.ad_id}
                </p>
                {!!job.conflicts.length && (
                  <p className="text-xs text-amber-800">
                    {ne ? 'फरक' : 'Check'} · {job.conflicts.map((k) => t.fields[k] || k).join(', ')}
                  </p>
                )}
              </button>
            ))}
          </div>
          {jobs.length > 4 && (
            <button className={button} aria-expanded={all} onClick={() => showAll(!all)}>
              {all ? (ne ? 'थोरै देखाउनुहोस्' : 'Show Less') : ne ? 'थप देखाउनुहोस्' : 'Show More'}
            </button>
          )}
        </>
      )}
      {data.preview && choice === data.suggested && (
        <details open className="rounded-xl bg-white p-3">
          <summary className="cursor-pointer font-semibold">
            {ne ? 'प्रारम्भिक तुलना · पुष्टि बाँकी' : 'Provisional comparison · awaiting confirmation'}
          </summary>
          {data.preview
            .filter((row) => row.reference != null)
            .map((row) => (
              <div
                key={row.field}
                className="flex flex-wrap justify-between gap-2 border-b border-line py-2 text-xs"
              >
                <span>
                  {t.fields[row.field]} · {row.offer && (ne ? 'अफर ' : 'Offer ') + row.offer}{' '}
                  {row.contract && (ne ? 'करार ' : 'Contract ') + row.contract} · DOFE {row.reference}
                </span>
                <StatusBadge status={row.outcome} />
              </div>
            ))}
        </details>
      )}
      {!!data.listings?.length && (
        <details open={data.listings.length <= 3}>
          <summary className="cursor-pointer">
            {ne ? 'अपुष्ट अभिलेख' : 'Unverified listings'} ({data.listings.length})
          </summary>
          {data.listings.map((role, i) => (
            <Listing key={i} role={role} />
          ))}
        </details>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {selected && selected.job_key !== data.linked?.job_key && (
          <button
            disabled={busy || !!editing}
            className="rounded-lg bg-teal px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
            onClick={() => {
              if (data.linked && !window.confirm(ne ? 'पुरानो सन्दर्भ बदल्ने हो?' : 'Replace the saved reference?'))
                return;
              change(path + '/reference', 'POST', {
                lot_no: selected.lot_no,
                job_key: choice,
                previous_job_key: data.linked?.job_key ?? null,
              });
            }}
          >
            {ne ? 'DOFE सन्दर्भ पुष्टि गर्नुहोस्' : 'Confirm DOFE Reference'}
          </button>
        )}
        <Link className={button} to={path + '/references'}>
          {ne ? 'पद बदल्नुहोस्' : 'Change Job Role'}
        </Link>
        {data.lot_no && (
          <button className={button} disabled={busy} onClick={() => change(url)}>
            {ne ? 'फेरि खोज्नुहोस्' : 'Search Again'}
          </button>
        )}
        {!data.linked && data.status !== 'skipped' && (
          <button
            disabled={busy}
            className={button}
            onClick={async () => {
              if (data.lot_no) {
                try {
                  await apiRequest(url + '?skip=true', { method: 'POST' });
                } catch (err) {
                  setError(ne ? (err.status === 409 ? 'प्रमाण फेरिएको वा बाझिएको छ। मूल कागजात जाँचेर फेरि खोज्नुहोस्।' : 'अभिलेख जाँच्न सकिएन। फेरि प्रयास गर्नुहोस्।') : err.message);
                  return;
                }
              }
              navigate(path + '/comparison');
            }}
          >
            {ne ? 'DOFE बिना जारी राख्नुहोस्' : 'Continue Without DOFE'}
          </button>
        )}
        {data.linked && (
          <Link className={button} to={path + '/comparison'}>
            {ne ? 'तुलना हेर्नुहोस्' : 'View comparison'}
          </Link>
        )}
      </div>
    </section>
  );
}
