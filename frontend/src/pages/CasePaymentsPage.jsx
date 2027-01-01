import { FeeReview } from '../components/FeeReview';
import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Download, Plus, Receipt, Trash2, Upload } from 'lucide-react';
import { apiRequest, buildAuthorizedFileUrl } from '../api/client';
import { CaseSubNav } from '../components/CaseSubNav';
import { useI18n } from '../context/I18nContext';

function paymentRequestId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function CasePaymentsPage() {
  const { caseId } = useParams();
  return <PaymentForm key={caseId} caseId={caseId} />;
}

function PaymentForm({ caseId }) {
  const { t, lang } = useI18n();
  const ne = lang === 'ne';
  const historyLabels = ne ? {
    amount: 'रकम', currency: 'मुद्रा', payment_date: 'मिति', category: 'वर्ग',
    description: 'विवरण', recipient: 'पाउने व्यक्ति', receipt_filename: 'रसिदको फाइल',
  } : {};
  const valueLabel = (field, value) => (field === 'category' ? t.paymentCategories[value] : value) || '—';
  const [summary, setSummary] = useState(null);
  const [editing, edit] = useState(null);
  const [saving, setSaving] = useState(false);
  // Retain only a random retry token across a reload after a lost response.
  const pendingKey = 'dravya_payment_request_' + caseId;
  const [form, setForm] = useState(() => ({
    request_id: sessionStorage.getItem(pendingKey) || paymentRequestId(),
    amount: '',
    currency: 'NPR',
    payment_date: new Date().toISOString().slice(0, 10),
    category: 'recruitment_service_charge',
    recipient: '',
    description: '',
  }));
  const [error, setError] = useState('');

  const load = async () => {
    const res = await apiRequest(`/cases/${caseId}/payments`);
    setSummary(res);
  };

  useEffect(() => {
    edit(null);
    setSummary(null);
    load();
  }, [caseId]);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      if (editing) {
        await apiRequest('/payments/' + editing, { method: 'PATCH', body: JSON.stringify(form) });
        edit(null);
      } else {
      sessionStorage.setItem(pendingKey, form.request_id);
      await apiRequest(`/cases/${caseId}/payments`, {
        method: 'POST',
        body: JSON.stringify(form),
      });
      sessionStorage.removeItem(pendingKey);
      }
      setForm({ ...form, request_id: paymentRequestId(), amount: '', recipient: '', description: '' });
      load();
    } catch (err) {
      if (err.status === 409) {
        sessionStorage.removeItem(pendingKey);
        setForm(current => ({ ...current, request_id: paymentRequestId() }));
        await load();
      }
      setError(ne ? (err.status === 413 ? 'फाइल धेरै ठूलो छ।' : err.status === 409 ? 'विवरण फेरिएको छ। फेरि जाँच्नुहोस्।' : 'विवरण र फाइलको ढाँचा जाँचेर पुनः प्रयास गर्नुहोस्।') : err.message);
    } finally { setSaving(false); }
  };

  const handleDelete = async (paymentId) => {
    if (!window.confirm(ne ? 'भुक्तानी हटाउनुहुन्छ?' : 'Delete this payment record?')) return;
    await apiRequest(`/payments/${paymentId}`, { method: 'DELETE' });
    load();
  };

  const handleUploadReceipt = async (paymentId, file) => {
    if (!file || saving) return;
    setSaving(true);
    setError("");
    try {
    const fd = new FormData();
    fd.append('file', file);
    await apiRequest(`/payments/${paymentId}/receipt`, { method: 'POST', body: fd });
    await load();
    } catch (err) {setError(ne ? (err.status === 413 ? 'फाइल धेरै ठूलो छ।' : err.status === 409 ? 'विवरण फेरिएको छ। फेरि जाँच्नुहोस्।' : 'विवरण र फाइलको ढाँचा जाँचेर पुनः प्रयास गर्नुहोस्।') : err.message);} finally {setSaving(false);}
  };

  return (
    <div className="space-y-6 [overflow-wrap:anywhere]">
      <h1 className="text-2xl font-bold text-[#10263A]">{t.nav.payments}</h1>
      <CaseSubNav caseId={caseId} />

      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-[#E1E8ED] p-4 shadow-sm">
            <div className="text-xs text-[#64748B]">{ne ? 'भुक्तानी संख्या' : 'Payments Recorded'}</div>
            <div className="text-2xl font-bold text-[#10263A] mt-1">{summary.count}</div>
          </div>
          <div className="bg-white rounded-2xl border border-[#E1E8ED] p-4 shadow-sm">
            <div className="text-xs text-[#64748B]">{ne ? 'मुद्रा अनुसार कुल' : 'Totals (By Currency)'}</div>
            <div className="text-sm font-bold text-[#087F83] mt-1.5 space-y-0.5">
              {Object.keys(summary.totals_by_currency).length === 0
                ? (ne ? 'छैन' : 'None')
                : Object.entries(summary.totals_by_currency).map(([cur, amt]) => (
                    <div key={cur}>
                      {Number(amt).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {cur}
                    </div>
                  ))}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-[#E1E8ED] p-4 shadow-sm">
            <div className="text-xs text-[#64748B]">{ne ? 'रसिद सहित' : 'With Receipt'}</div>
            <div className="text-2xl font-bold text-[#23836B] mt-1">{summary.with_receipt}</div>
          </div>
          <div className="bg-white rounded-2xl border border-[#E1E8ED] p-4 shadow-sm">
            <div className="text-xs text-[#64748B]">{ne ? 'रसिद बिना' : 'Without Receipt'}</div>
            <div className="text-2xl font-bold text-[#B76A18] mt-1">{summary.without_receipt}</div>
          </div>
        </div>
      )}

      <FeeReview risks={summary?.risks} />
      {summary?.dofe_reference_charge_note && (
        <div className="p-4 rounded-xl bg-[#EAF7F4] border border-[#087F83]/25 text-xs text-[#086467]">
          {ne ? `DOFE अभिलेखमा देखाइएको सेवा शुल्क · ${summary.reference_charge}। आधिकारिक रसिदसँग तुलना गर्नुहोस्।` : summary.dofe_reference_charge_note}
        </div>
      )}

      <form onSubmit={handleAdd} className="bg-white rounded-2xl border border-[#E1E8ED] p-6 space-y-4 shadow-sm">
        <h2 className="text-lg font-bold text-[#10263A]">{editing ? (ne ? 'भुक्तानी सच्याउनुहोस्' : 'Edit payment') : ne ? 'नयाँ भुक्तानी राख्नुहोस्' : 'Record New Payment'}</h2>
        {error && <div className="p-3 rounded-lg bg-[#FEF2F2] text-[#C44848] text-sm">{error}</div>}
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">{ne ? 'रकम *' : 'Amount *'}</label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E1E8ED] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">{ne ? 'मुद्रा *' : 'Currency *'}</label>
            <select
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E1E8ED] bg-white text-sm"
            >
              <option value="NPR">NPR</option>
              <option value="USD">USD</option>
              <option value="AED">AED</option>
              <option value="QAR">QAR</option>
              <option value="KWD">KWD</option>
              <option value="SAR">SAR</option>
              <option value="MYR">MYR</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">{ne ? 'भुक्तानी मिति *' : 'Payment Date *'}</label>
            <input
              type="date"
              required
              value={form.payment_date}
              onChange={(e) => setForm({ ...form, payment_date: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E1E8ED] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">{ne ? 'वर्ग' : 'Category'}</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E1E8ED] bg-white text-sm"
            >
              {Object.entries(t.paymentCategories).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">{ne ? 'पाउने व्यक्ति' : 'Recipient'}</label>
            <input
              placeholder={ne ? 'संस्था / क्लिनिक / व्यक्ति' : 'Agency / Clinic / Person'}
              value={form.recipient}
              onChange={(e) => setForm({ ...form, recipient: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E1E8ED] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">{ne ? 'विवरण' : 'Description'}</label>
            <input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E1E8ED] text-sm"
            />
          </div>
        </div>
        <button
          type="submit" disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold"
        >
          <Plus className="w-4 h-4" /> {editing ? (ne ? 'सच्याएर राख्नुहोस्' : 'Save changes') : ne ? 'भुक्तानी थप्नुहोस्' : 'Add Payment'}
        </button>
        {editing && <button type="button" className="ml-3" onClick={() => {
          edit(null); setForm({...form, request_id:paymentRequestId(),amount:'',recipient:'',description:''});
        }}>{ne ? 'रद्द' : 'Cancel'}</button>}
      </form>
      {!!summary?.history?.length && <details className="rounded-xl border p-4 bg-white text-sm [overflow-wrap:anywhere]">
        <summary>{ne ? 'सुधार इतिहास' : 'Correction history'}</summary>
        {summary.history.map((entry,i) => <div className="mt-3" key={i}>
          <strong>#{entry.payment_id} · {entry.at.slice(0,16).replace('T',' ')}</strong>
          {entry.receipt && <p>{ne ? 'रसिद परिवर्तन' : 'Receipt updated'}</p>}
          {Object.keys(entry.before).filter(k => entry.before[k] !== entry.after[k]).map(k =>
            <p key={k}>{historyLabels[k] || k.replaceAll('_',' ')} · {valueLabel(k, entry.before[k])} → {valueLabel(k, entry.after[k])}</p>)}
        </div>)}
      </details>}

      <div className="bg-white rounded-2xl border border-[#E1E8ED] divide-y divide-[#E1E8ED] shadow-sm">
        {!summary?.items?.length ? (
          <div className="p-8 text-center text-[#64748B]">{ne ? 'भुक्तानी रेकर्ड छैन।' : 'No recruitment payments recorded for this case yet.'}</div>
        ) : (
          summary.items.map((p) => (
            <div key={p.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#EAF7F4] text-[#087F83] flex items-center justify-center shrink-0">
                  <Receipt className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-[#10263A]">
                    {p.amount_text ?? p.amount.toLocaleString()} {p.currency}{' '}
                    <span className="font-normal text-xs text-[#64748B]">
                      • {t.paymentCategories[p.category] || p.category}
                    </span>
                  </div>
                  <div className="text-xs text-[#64748B] mt-0.5">
                    {ne ? 'मिति' : 'Date:'} {p.payment_date} {p.recipient ? `• ${ne ? 'पाउने व्यक्ति' : 'Paid to'} ${p.recipient}` : ''}{' '}
                    {p.description ? `• ${p.description}` : ''}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" disabled={saving} className="text-sm font-semibold text-teal" onClick={()=>{
                  edit(p.id);
                  setForm({amount:p.amount_text || String(p.amount),currency:p.currency,category:p.category,payment_date:p.payment_date,
                    description:p.description || '',recipient:p.recipient || ''});
                  document.querySelector('input[type=number]')?.focus();
                }}>{ne ? 'सच्याउनुहोस्' : 'Edit'}</button>
                {p.has_receipt && (
                  <a
                    href={buildAuthorizedFileUrl(`/payments/${p.id}/receipt`)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#EAF7F4] text-[#23836B] text-xs font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" /> {ne ? 'रसिद' : 'Receipt'}
                  </a>
                )}
                  <label className="cursor-pointer inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E1E8ED] text-xs font-semibold text-[#10263A] hover:bg-[#F7F9FB]">
                    <Upload className="w-3.5 h-3.5" /> {p.has_receipt ? (ne ? 'रसिद फेर्नुहोस्' : 'Replace receipt') : (ne ? 'रसिद थप्नुहोस्' : 'Upload Receipt')}
                    <input
                      type="file"
                      className="hidden"
                      accept=".pdf,.png,.jpg,.jpeg,.webp"
                      onChange={(e) => {
                        handleUploadReceipt(p.id, e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                <button
                  type="button"
                  onClick={() => handleDelete(p.id)}
                  className="p-2 text-[#C44848] hover:bg-[#FEF2F2] rounded-lg"
                  aria-label={ne ? 'भुक्तानी हटाउनुहोस्' : 'Delete payment'}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
