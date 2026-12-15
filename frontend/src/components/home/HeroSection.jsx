import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calculator, ChevronDown, Plus, Search, X } from 'lucide-react';
import pokharaWide from '../../assets/dravya-pokhara-wide.webp';
import pokharaMobile from '../../assets/dravya-pokhara-mobile.webp';
import { compareSalaries } from '../../features/home/numberUtils';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';

const CURRENCIES = ['AED', 'QAR', 'SAR', 'MYR', 'KWD', 'BHD', 'OMR', 'NPR', 'USD'];

export function HeroSection({ onCheckDofeClick, onAddSalaryQuestion }) {
  const { user } = useAuth();
  const { lang } = useI18n();

  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [interactiveMode, setInteractiveMode] = useState(false);
  const [offerAmount, setOfferAmount] = useState('');
  const [offerCurrency, setOfferCurrency] = useState('AED');
  const [offerPeriod, setOfferPeriod] = useState('monthly');
  const [contractAmount, setContractAmount] = useState('');
  const [contractCurrency, setContractCurrency] = useState('AED');
  const [contractPeriod, setContractPeriod] = useState('monthly');
  const [questionAdded, setQuestionAdded] = useState(false);

  const comparison = compareSalaries({
    offerAmount,
    offerCurrency,
    offerPeriod,
    contractAmount,
    contractCurrency,
    contractPeriod,
  });

  const handleClear = () => {
    setOfferAmount('');
    setContractAmount('');
    setOfferCurrency('AED');
    setContractCurrency('AED');
    setOfferPeriod('monthly');
    setContractPeriod('monthly');
    setQuestionAdded(false);
  };

  const handleOpenCompare = () => {
    setInteractiveMode(true);
    setMobilePanelOpen(true);
    handleClear();
  };

  const buildSalaryQuestion = () => {
    if (comparison.status === 'lower') {
      return lang === 'ne'
        ? `मेरो अफर लेटर र करारपत्रमा आधारभूत तलब ${comparison.currency} ${comparison.difference.toLocaleString()} फरक किन छ?`
        : `Why does my contract list ${comparison.currency} ${comparison.difference.toLocaleString()} less per month than my offer letter?`;
    }
    if (comparison.status === 'currency_mismatch' || comparison.status === 'period_mismatch') {
      return lang === 'ne'
        ? 'अफर लेटर र करारपत्रको तलब एउटै मुद्रा र मासिक आधारमा स्पष्ट लेखिएको छ?'
        : 'Can the basic salary in my offer letter and contract be stated in the same currency and pay period?';
    }
    return lang === 'ne'
      ? 'भत्ता नजोडी मेरो मासिक आधारभूत तलब कति हो र कुन मुद्रामा दिइन्छ?'
      : 'What is my basic monthly salary, in which currency, before allowances?';
  };

  const handleAddQuestion = () => {
    onAddSalaryQuestion?.(buildSalaryQuestion());
    setQuestionAdded(true);
  };

  const verifyTarget = user ? '/cases/create' : '/register?next=%2Fcases%2Fcreate';

  return (
    <section className="relative overflow-hidden bg-[#0B252E] text-white">
      <picture className="pointer-events-none select-none">
        <source media="(max-width: 767px)" srcSet={pokharaMobile} />
        <img
          src={pokharaWide}
          alt=""
          fetchPriority="high"
          className="absolute inset-0 w-full h-full object-cover object-[50%_46%]"
        />
      </picture>
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(135deg, rgba(11, 37, 46, 0.92), rgba(15, 52, 67, 0.85))',
        }}
      />

      <div className="relative max-w-[1200px] mx-auto px-4 sm:px-6 py-10 sm:py-14 lg:py-16 grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left-aligned headline & actions */}
        <div className="lg:col-span-6 space-y-5">
          <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold text-white leading-tight tracking-tight">
            {lang === 'ne'
              ? 'के अफर लेटर र करारपत्रका सर्तहरू मिल्छन्?'
              : 'Does your contract match your offer?'}
          </h1>

          <p className="text-base sm:text-lg text-slate-100 leading-relaxed max-w-xl">
            {lang === 'ne'
              ? 'तलब, काम गर्ने समय र सुविधा तुलना गर्नुहोस्। वैदेशिक रोजगार विभागको विवरण हेर्नुहोस् र हस्ताक्षर गर्नुअघि के सोध्ने थाहा पाउनुहोस्।'
              : 'Compare pay, hours and benefits. Check the DOFE record and find out what to ask before you sign.'}
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={onCheckDofeClick}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D7A7A] hover:bg-[#0b6868] text-white text-sm font-semibold shadow-sm transition-colors"
            >
              <Search className="w-4 h-4" />
              <span>
                {lang === 'ne' ? 'विभागको अभिलेख खोज्नुहोस्' : 'Check DOFE Record'}
              </span>
            </button>
            <Link
              to={verifyTarget}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-[#0B252E] hover:bg-slate-100 text-sm font-semibold shadow-sm transition-colors"
            >
              <span>
                {lang === 'ne' ? 'मेरा कागजात जाँच्नुहोस्' : 'Verify My Documents'}
              </span>
              <ArrowRight className="w-4 h-4 text-[#0D7A7A]" />
            </Link>
          </div>
        </div>

        {/* Right-hand Salary Comparison Panel (collapsible summary on <md phones) */}
        <div className="lg:col-span-6 lg:pl-6">
          <div className="md:hidden mb-2">
            <button
              type="button"
              onClick={() => setMobilePanelOpen(!mobilePanelOpen)}
              aria-expanded={mobilePanelOpen}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white text-[#0B252E] font-semibold text-sm flex items-center justify-between shadow-sm"
            >
              <span className="inline-flex items-center gap-2">
                <Calculator className="w-4 h-4 text-[#0D7A7A]" />
                <span>{lang === 'ne' ? 'दुई तलब तुलना गर्नुहोस्' : 'Compare two salaries'}</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${mobilePanelOpen ? 'rotate-180' : ''}`}
              />
            </button>
          </div>

          <div
            className={`${
              mobilePanelOpen ? 'block' : 'hidden md:block'
            } bg-white text-[#182532] rounded-2xl border border-[#E1E8ED] shadow-xl p-5 sm:p-6 space-y-4`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#0B252E]">
                {lang === 'ne' ? 'नमूना तलब तुलना' : 'Sample Salary Comparison'}
              </h2>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900">
                {interactiveMode
                  ? lang === 'ne'
                    ? 'आधारभूत तलब तुलना'
                    : 'Basic pay comparison'
                  : lang === 'ne'
                  ? 'उदाहरण मात्र · मासिक आधारभूत तलब'
                  : 'Example only · Monthly basic pay'}
              </span>
            </div>

            {!interactiveMode ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#F7F9FB] border border-[#E1E8ED] text-sm">
                  <span className="text-[#475569]">
                    {lang === 'ne' ? 'अफर लेटर' : 'Offer letter'}
                  </span>
                  <span className="font-bold text-[#0B252E]">AED 1,200</span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#F7F9FB] border border-[#E1E8ED] text-sm">
                  <span className="text-[#475569]">
                    {lang === 'ne' ? 'रोजगार करारपत्र' : 'Employment contract'}
                  </span>
                  <span className="font-bold text-[#0B252E]">AED 1,000</span>
                </div>
                <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-sm font-semibold text-amber-900">
                  {lang === 'ne'
                    ? 'करारपत्रमा मासिक AED 200 कम लेखिएको छ।'
                    : 'The contract lists AED 200 less per month.'}
                </div>
                <button
                  type="button"
                  onClick={handleOpenCompare}
                  className="w-full min-h-[44px] mt-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0D7A7A] hover:bg-[#0b6868] text-white text-sm font-semibold transition-colors"
                >
                  <Calculator className="w-4 h-4" />
                  <span>{lang === 'ne' ? 'मेरो रकम तुलना गर्नुहोस्' : 'Compare my amounts'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-[#64748B]">
                  {lang === 'ne'
                    ? 'भत्ता नजोडी दुवै कागजातको एउटै आधारभूत तलब राख्नुहोस् (नेपाली अंक पनि चल्छ)।'
                    : 'Enter basic pay only (without mixing allowances) for both documents. Nepali digits are accepted.'}
                </p>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="hero-offer-salary" className="block text-xs font-semibold text-[#0B252E]">
                      {lang === 'ne' ? 'अफर लेटर तलब' : 'Offer letter basic pay'}
                    </label>
                    <input
                      id="hero-offer-salary"
                      type="text"
                      inputMode="decimal"
                      placeholder="1200"
                      value={offerAmount}
                      onChange={(e) => setOfferAmount(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD5E1] text-base text-[#0B252E]"
                    />
                    <div className="flex gap-2">
                      <select
                        aria-label="Offer currency"
                        value={offerCurrency}
                        onChange={(e) => setOfferCurrency(e.target.value)}
                        className="flex-1 min-h-[40px] px-2 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                      >
                        {CURRENCIES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                      <select
                        aria-label="Offer pay period"
                        value={offerPeriod}
                        onChange={(e) => setOfferPeriod(e.target.value)}
                        className="flex-1 min-h-[40px] px-2 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                      >
                        <option value="monthly">{lang === 'ne' ? 'मासिक' : 'Monthly'}</option>
                        <option value="hourly">{lang === 'ne' ? 'घण्टा' : 'Hourly'}</option>
                        <option value="uncertain">{lang === 'ne' ? 'अस्पष्ट' : 'Uncertain'}</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="hero-contract-salary" className="block text-xs font-semibold text-[#0B252E]">
                      {lang === 'ne' ? 'करारपत्र तलब' : 'Contract basic pay'}
                    </label>
                    <input
                      id="hero-contract-salary"
                      type="text"
                      inputMode="decimal"
                      placeholder="1000"
                      value={contractAmount}
                      onChange={(e) => setContractAmount(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD5E1] text-base text-[#0B252E]"
                    />
                    <div className="flex gap-2">
                      <select
                        aria-label="Contract currency"
                        value={contractCurrency}
                        onChange={(e) => setContractCurrency(e.target.value)}
                        className="flex-1 min-h-[40px] px-2 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                      >
                        {CURRENCIES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                      <select
                        aria-label="Contract pay period"
                        value={contractPeriod}
                        onChange={(e) => setContractPeriod(e.target.value)}
                        className="flex-1 min-h-[40px] px-2 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                      >
                        <option value="monthly">{lang === 'ne' ? 'मासिक' : 'Monthly'}</option>
                        <option value="hourly">{lang === 'ne' ? 'घण्टा' : 'Hourly'}</option>
                        <option value="uncertain">{lang === 'ne' ? 'अस्पष्ट' : 'Uncertain'}</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Comparison Result */}
                {comparison.status === 'currency_mismatch' && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    {lang === 'ne'
                      ? 'मुद्रा फरक छ। रकम रूपान्तरण नगरी एउटै मुद्रामा लिखित पुष्टि माग्नुहोस्।'
                      : 'Currencies differ. Do not convert manually—confirm the exact written currency in both documents.'}
                  </div>
                )}
                {comparison.status === 'period_mismatch' && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    {lang === 'ne'
                      ? 'भुक्तानी अवधि फरक वा अस्पष्ट छ। मासिक आधारभूत तलब स्पष्ट पार्नुहोस्।'
                      : 'Pay periods differ or are uncertain. Confirm whether both amounts represent monthly basic pay.'}
                  </div>
                )}
                {comparison.status === 'lower' && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm font-semibold text-amber-900">
                    {lang === 'ne'
                      ? `करारपत्रमा ${comparison.currency} ${comparison.difference.toLocaleString()} कम लेखिएको छ।`
                      : `The contract lists ${comparison.currency} ${comparison.difference.toLocaleString()} less per ${comparison.period === 'hourly' ? 'hour' : 'month'}.`}
                  </div>
                )}
                {comparison.status === 'higher' && (
                  <div className="p-3 rounded-xl bg-[#EAF7F4] border border-[#0D7A7A]/30 text-sm font-semibold text-[#0B252E]">
                    {lang === 'ne'
                      ? `करारपत्रमा ${comparison.currency} ${comparison.difference.toLocaleString()} बढी लेखिएको छ।`
                      : `The contract lists ${comparison.currency} ${comparison.difference.toLocaleString()} more per ${comparison.period === 'hourly' ? 'hour' : 'month'}.`}
                  </div>
                )}
                {comparison.status === 'equal' && (
                  <div className="p-3 rounded-xl bg-[#EAF7F4] border border-[#0D7A7A]/30 text-sm font-semibold text-[#0B252E]">
                    {lang === 'ne'
                      ? 'दुवै कागजातमा आधारभूत तलब बराबर छ।'
                      : 'Both documents list the same basic pay.'}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleAddQuestion}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D7A7A] hover:bg-[#0b6868] text-white text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {questionAdded
                        ? lang === 'ne'
                          ? 'प्रश्न सूचीमा थपियो'
                          : 'Added to question list'
                        : lang === 'ne'
                        ? 'तलब प्रश्न थप्नुहोस्'
                        : 'Add salary question'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClear}
                    className="min-h-[44px] inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#E1E8ED] text-xs font-semibold text-[#64748B] hover:text-[#0B252E]"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{lang === 'ne' ? 'खाली गर्नुहोस्' : 'Clear'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
