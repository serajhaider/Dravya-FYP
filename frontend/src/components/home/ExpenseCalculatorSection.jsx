import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Edit2, Plus, Trash2, X } from 'lucide-react';
import { calculateExpenseTotals, parsePositiveDecimal } from '../../features/home/numberUtils';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';

const CATEGORIES = [
  { key: 'recruitment_service_charge', en: 'Agency fees', ne: 'एजेन्सी शुल्क' },
  { key: 'medical_examination', en: 'Medical checks', ne: 'स्वास्थ्य परीक्षण' },
  { key: 'orientation', en: 'Orientation', ne: 'अभिमुखीकरण तालिम' },
  { key: 'visa_related', en: 'Visas', ne: 'भिसा खर्च' },
  { key: 'insurance', en: 'Insurance', ne: 'बीमा' },
  { key: 'document_preparation', en: 'Documents', ne: 'कागजात तयारी' },
  { key: 'travel_expense', en: 'Travel', ne: 'यात्रा खर्च' },
  { key: 'other', en: 'Other', ne: 'अन्य' },
];

const CURRENCIES = ['NPR', 'AED', 'QAR', 'SAR', 'MYR', 'USD'];

const EXAMPLE_EXPENSES = [
  { id: 'ex-1', category: 'medical_examination', labelEn: 'Pre-departure Medical', labelNe: 'स्वास्थ्य परीक्षण', amount: 6500, currency: 'NPR' },
  { id: 'ex-2', category: 'orientation', labelEn: 'Orientation Fee', labelNe: 'अभिमुखीकरण शुल्क', amount: 700, currency: 'NPR' },
  { id: 'ex-3', category: 'recruitment_service_charge', labelEn: 'Agency Service Charge', labelNe: 'एजेन्सी सेवा शुल्क', amount: 10000, currency: 'NPR' },
];

export function ExpenseCalculatorSection() {
  const { lang } = useI18n();
  const { user } = useAuth();

  const [entries, setEntries] = useState([]);
  const [showExample, setShowExample] = useState(false);
  const [category, setCategory] = useState('recruitment_service_charge');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('NPR');
  const [date, setDate] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');

  const totals = calculateExpenseTotals(entries);
  const recordTarget = user ? '/payments' : '/register?next=%2Fpayments';

  const getCategoryLabel = (key) => {
    const found = CATEGORIES.find((c) => c.key === key);
    return found ? (lang === 'ne' ? found.ne : found.en) : key;
  };

  const handleAddOrSave = (e) => {
    e.preventDefault();
    const parsed = parsePositiveDecimal(amount);
    if (parsed === null || parsed <= 0) {
      setError(
        lang === 'ne'
          ? 'कृपया शून्यभन्दा बढी सही रकम राख्नुहोस्।'
          : 'Please enter a valid positive amount.'
      );
      return;
    }
    setError('');
    if (editingId) {
      setEntries((prev) =>
        prev.map((item) =>
          item.id === editingId ? { ...item, category, amount: parsed, currency, date } : item
        )
      );
      setEditingId(null);
    } else {
      setEntries((prev) => [
        ...prev,
        { id: `exp-${Date.now()}`, category, amount: parsed, currency, date },
      ]);
    }
    setAmount('');
    setDate('');
  };

  const handleEdit = (item) => {
    setEditingId(item.id);
    setCategory(item.category);
    setAmount(String(item.amount));
    setCurrency(item.currency);
    setDate(item.date || '');
    setError('');
  };

  const handleRemove = (id) => {
    setEntries((prev) => prev.filter((item) => item.id !== id));
    if (editingId === id) {
      setEditingId(null);
      setAmount('');
    }
  };

  const handleClear = () => {
    setEntries([]);
    setEditingId(null);
    setAmount('');
    setDate('');
    setError('');
  };

  return (
    <section id="expense-calculator" className="bg-[#F7F9FB] border-b border-[#E1E8ED] py-12 scroll-mt-20">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 grid lg:grid-cols-12 gap-8 items-start">
        {/* Left side */}
        <div className="lg:col-span-5 space-y-4">
          <h2 className="text-xl sm:text-2xl font-bold text-[#0B252E]">
            {lang === 'ne' ? 'मैले कति खर्च गरें?' : 'How much have I spent?'}
          </h2>
          <p className="text-sm text-[#475569] leading-relaxed">
            {lang === 'ne'
              ? 'श्रमिकहरूले एजेन्सी शुल्क, स्वास्थ्य परीक्षण, अभिमुखीकरण, भिसा, बीमा र यात्रा खर्चको रकम, मिति, प्राप्तकर्ता र रसिदको अभिलेख राख्न सक्छन्। फरक मुद्रालाई कहिल्यै नमिसाई अलग-अलग जोड देखाइन्छ।'
              : 'Keep a clear record of recruitment costs, dates, recipients, and receipts. Totals stay grouped strictly by currency so different currencies are never mixed.'}
          </p>
          <p className="text-xs text-[#64748B]">
            {lang === 'ne'
              ? 'यहाँको अतिथि तालिका तपाईंको ब्राउजर स्मृतिमा मात्र रहन्छ। रसिद र टिप्पणी सुरक्षित गर्न साइन इन गरी केसमा जोड्नुहोस्।'
              : 'Guest entries stay in memory only and are not saved to a server. Sign in to save receipts, recipients, and dates in a private case.'}
          </p>
          <div className="pt-1 flex flex-wrap gap-3">
            <Link
              to={recordTarget}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D7A7A] hover:bg-[#0b6868] text-white text-sm font-semibold"
            >
              <span>{lang === 'ne' ? 'तपाईंको खर्च अभिलेख राख्नुहोस्' : 'Record your payments'}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <button
              type="button"
              onClick={() => setShowExample(!showExample)}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-slate-50 text-xs font-semibold text-[#0B252E]"
            >
              {showExample
                ? lang === 'ne'
                  ? 'उदाहरण लुकाउनुहोस्'
                  : 'Hide example'
                : lang === 'ne'
                ? 'उदाहरण देखाउनुहोस्'
                : 'Show example'}
            </button>
          </div>

          {showExample && (
            <div className="bg-white rounded-xl border border-amber-200 p-4 space-y-2 text-xs">
              <div className="font-semibold text-amber-900">
                {lang === 'ne'
                  ? 'उदाहरण रकम मात्र। वास्तविक खर्च फरक पर्न सक्छ।'
                  : 'Example amounts only. Actual costs vary.'}
              </div>
              <div className="divide-y divide-[#E1E8ED]">
                {EXAMPLE_EXPENSES.map((ex) => (
                  <div key={ex.id} className="py-1.5 flex justify-between">
                    <span className="text-[#475569]">{lang === 'ne' ? ex.labelNe : ex.labelEn}</span>
                    <span className="font-semibold text-[#0B252E]">
                      {ex.currency} {ex.amount.toLocaleString()}
                    </span>
                  </div>
                ))}
                <div className="pt-2 flex justify-between font-bold text-[#0B252E]">
                  <span>{lang === 'ne' ? 'उदाहरण कुल' : 'Example Total'}</span>
                  <span>NPR 17,200</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right side: Usable guest expense table */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E1E8ED] p-5 sm:p-6 shadow-sm space-y-4">
          <form onSubmit={handleAddOrSave} className="grid sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-4">
              <label htmlFor="exp-cat" className="block text-xs font-semibold text-[#475569] mb-1">
                {lang === 'ne' ? 'खर्च शीर्षक' : 'Category'}
              </label>
              <select
                id="exp-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {lang === 'ne' ? c.ne : c.en}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="exp-amt" className="block text-xs font-semibold text-[#475569] mb-1">
                {lang === 'ne' ? 'रकम' : 'Amount'}
              </label>
              <input
                id="exp-amt"
                type="text"
                inputMode="decimal"
                placeholder="10000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD5E1] text-base"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="exp-cur" className="block text-xs font-semibold text-[#475569] mb-1">
                {lang === 'ne' ? 'मुद्रा' : 'Currency'}
              </label>
              <select
                id="exp-cur"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full min-h-[44px] px-2 py-2 rounded-xl border border-[#CBD5E1] bg-white text-sm"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#0B252E] hover:bg-[#0F3443] text-white text-sm font-semibold"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {editingId
                    ? lang === 'ne'
                      ? 'अद्यावधिक'
                      : 'Update'
                    : lang === 'ne'
                    ? 'खर्च थप्नुहोस्'
                    : 'Add expense'}
                </span>
              </button>
            </div>
          </form>

          {error && (
            <div className="p-2.5 rounded-xl bg-[#FEF2F2] text-xs text-[#C44848]">{error}</div>
          )}

          {entries.length === 0 ? (
            <div className="p-6 text-center rounded-xl bg-[#F7F9FB] border border-[#E1E8ED] text-xs text-[#64748B]">
              {lang === 'ne'
                ? 'अहिलेसम्म कुनै खर्च थपिएको छैन। माथि रकम राखी सुरु गर्नुहोस्।'
                : 'No expenses added yet. Enter an amount above to total your costs by currency.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E1E8ED] text-xs font-semibold uppercase text-[#64748B]">
                    <th className="py-2 pr-3">{lang === 'ne' ? 'शीर्षक' : 'Category'}</th>
                    <th className="py-2 pr-3">{lang === 'ne' ? 'रकम' : 'Amount'}</th>
                    <th className="py-2 text-right">{lang === 'ne' ? 'कार्य' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E1E8ED]">
                  {entries.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 pr-3 text-[#0B252E] font-medium">
                        {getCategoryLabel(item.category)}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-[#0B252E]">
                        {item.currency} {item.amount.toLocaleString()}
                      </td>
                      <td className="py-2.5 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => handleEdit(item)}
                          aria-label="Edit expense"
                          className="p-1.5 text-[#64748B] hover:text-[#0B252E]"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemove(item.id)}
                          aria-label="Remove expense"
                          className="p-1.5 text-[#64748B] hover:text-[#C44848]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="pt-3 border-t border-[#E1E8ED] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-3 text-sm font-bold text-[#0B252E]">
              {Object.keys(totals).length === 0 ? (
                <span className="text-xs font-normal text-[#64748B]">
                  {lang === 'ne' ? 'कुल: ०' : 'Total: 0'}
                </span>
              ) : (
                Object.entries(totals).map(([cur, val]) => (
                  <span key={cur} className="px-3 py-1 rounded-lg bg-[#EAF7F4] text-[#0B252E]">
                    {cur} {val.toLocaleString()}
                  </span>
                ))
              )}
            </div>
            {entries.length > 0 && (
              <button
                type="button"
                onClick={handleClear}
                className="min-h-[40px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E1E8ED] text-xs font-semibold text-[#64748B] hover:text-[#0B252E]"
              >
                <X className="w-3.5 h-3.5" />
                <span>{lang === 'ne' ? 'खाली गर्नुहोस्' : 'Clear'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
