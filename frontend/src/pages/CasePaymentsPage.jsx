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
  const { t, lang } = useI18n();
  const ne = lang === 'ne';
  const [summary, setSummary] = useState(null);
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
    load();
  }, [caseId]);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      sessionStorage.setItem(pendingKey, form.request_id);
      await apiRequest(`/cases/${caseId}/payments`, {
        method: 'POST',
        body: JSON.stringify(form),
      });
      sessionStorage.removeItem(pendingKey);
      setForm({ ...form, request_id: paymentRequestId(), amount: '', recipient: '', description: '' });
      load();
    } catch (err) {
      if (err.status === 409) {
        sessionStorage.removeItem(pendingKey);
        setForm(current => ({ ...current, request_id: paymentRequestId() }));
        await load();
      }
      setError(err.message);
    } finally { setSaving(false); }
  };

  const handleDelete = async (paymentId) => {
    if (!window.confirm('Delete this payment record?')) return;
    await apiRequest(`/payments/${paymentId}`, { method: 'DELETE' });
    load();
  };

  const handleUploadReceipt = async (paymentId, file) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    await apiRequest(`/payments/${paymentId}/receipt`, { method: 'POST', body: fd });
    load();
  };

  return (
    <div className="space-y-6">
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
                ? 'None'
                : Object.entries(summary.totals_by_currency).map(([cur, amt]) => (
                    <div key={cur}>
                      {amt.toLocaleString()} {cur}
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
          {summary.dofe_reference_charge_note}
        </div>
      )}

      <form onSubmit={handleAdd} className="bg-white rounded-2xl border border-[#E1E8ED] p-6 space-y-4 shadow-sm">
        <h2 className="text-lg font-bold text-[#10263A]">{ne ? 'नयाँ भुक्तानी राख्नुहोस्' : 'Record New Payment'}</h2>
        {error && <div className="p-3 rounded-lg bg-[#FEF2F2] text-[#C44848] text-sm">{error}</div>}
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">Amount *</label>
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
            <label className="block text-xs font-medium text-[#64748B] mb-1">Currency *</label>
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
            <label className="block text-xs font-medium text-[#64748B] mb-1">Payment Date *</label>
            <input
              type="date"
              required
              value={form.payment_date}
              onChange={(e) => setForm({ ...form, payment_date: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E1E8ED] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">Category</label>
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
            <label className="block text-xs font-medium text-[#64748B] mb-1">Recipient</label>
            <input
              placeholder="Agency / Clinic / Person"
              value={form.recipient}
              onChange={(e) => setForm({ ...form, recipient: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#E1E8ED] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">Description</label>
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
          <Plus className="w-4 h-4" /> {ne ? 'भुक्तानी थप्नुहोस्' : 'Add Payment'}
        </button>
      </form>

      <div className="bg-white rounded-2xl border border-[#E1E8ED] divide-y divide-[#E1E8ED] shadow-sm">
        {!summary?.items?.length ? (
          <div className="p-8 text-center text-[#64748B]">No recruitment payments recorded for this case yet.</div>
        ) : (
          summary.items.map((p) => (
            <div key={p.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#EAF7F4] text-[#087F83] flex items-center justify-center shrink-0">
                  <Receipt className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-[#10263A]">
                    {p.amount.toLocaleString()} {p.currency}{' '}
                    <span className="font-normal text-xs text-[#64748B]">
                      • {t.paymentCategories[p.category] || p.category}
                    </span>
                  </div>
                  <div className="text-xs text-[#64748B] mt-0.5">
                    Date: {p.payment_date} {p.recipient ? `• Paid to: ${p.recipient}` : ''}{' '}
                    {p.description ? `• ${p.description}` : ''}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {p.has_receipt ? (
                  <a
                    href={buildAuthorizedFileUrl(`/payments/${p.id}/receipt`)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#EAF7F4] text-[#23836B] text-xs font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" /> Receipt
                  </a>
                ) : (
                  <label className="cursor-pointer inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E1E8ED] text-xs font-semibold text-[#10263A] hover:bg-[#F7F9FB]">
                    <Upload className="w-3.5 h-3.5" /> Upload Receipt
                    <input
                      type="file"
                      className="hidden"
                      accept=".pdf,.png,.jpg,.jpeg,.webp"
                      onChange={(e) => handleUploadReceipt(p.id, e.target.files?.[0])}
                    />
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => handleDelete(p.id)}
                  className="p-2 text-[#C44848] hover:bg-[#FEF2F2] rounded-lg"
                  aria-label="Delete payment"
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
