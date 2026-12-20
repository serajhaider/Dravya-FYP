import React, { useState } from 'react';
import { Calculator } from 'lucide-react';
import { compareSalaries } from '../../features/home/numberUtils';
import { useI18n } from '../../context/I18nContext';

const CURRENCIES = ['AED', 'QAR', 'SAR', 'MYR', 'KWD', 'BHD', 'OMR', 'NPR', 'USD'];

export function SalaryComparisonSection({ onAddSalaryQuestion }) {
  const { lang } = useI18n();
  const [offerAmount, setOfferAmount] = useState('');
  const [offerCurrency, setOfferCurrency] = useState('AED');
  const [offerPeriod, setOfferPeriod] = useState('monthly');
  const [contractAmount, setContractAmount] = useState('');
  const [contractCurrency, setContractCurrency] = useState('AED');
  const [contractPeriod, setContractPeriod] = useState('monthly');

  const comparison = compareSalaries({
    offerAmount,
    offerCurrency,
    offerPeriod,
    contractAmount,
    contractCurrency,
    contractPeriod,
  });

  const addQuestion = () => {
    const question =
      comparison.status === 'lower'
        ? lang === 'ne'
          ? `मेरो प्रस्तावपत्र र करारपत्रमा आधारभूत तलब ${comparison.currency} ${comparison.difference.toLocaleString()} ले किन फरक छ?`
          : `Why does my contract list ${comparison.currency} ${comparison.difference.toLocaleString()} less than my offer letter?`
        : lang === 'ne'
          ? 'मेरो प्रस्तावपत्र र करारपत्रमा उल्लेख भएको आधारभूत तलब तुलना गर्न मद्दत गर्नुहोस्।'
          : 'Help me compare the basic salary in my offer letter and contract.';
    onAddSalaryQuestion?.(question);
  };

  const periodLabel = (period) => {
    if (period === 'hourly') return lang === 'ne' ? 'घण्टा' : 'hour';
    return lang === 'ne' ? 'महिना' : 'month';
  };

  return (
    <section id="compare-my-pay" className="scroll-mt-20 border-b border-[#E1E8ED] bg-white py-12 sm:py-16">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
        <div>
          <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#EAF7F4] text-[#0D7A7A]">
            <Calculator className="h-5 w-5" />
          </div>
          <h2 className="text-2xl font-bold text-[#0B252E]">
            {lang === 'ne' ? 'मेरो तलब तुलना गर्नुहोस्' : 'Compare my pay'}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
            {lang === 'ne'
              ? 'प्रस्तावपत्र र करारपत्रमा लेखिएको आधारभूत तलब तुलना गर्नुहोस्। फरक मुद्रा वा भुक्तानी अवधिलाई रूपान्तरण गरिँदैन।'
              : 'Compare the basic pay stated in your offer and contract. Different currencies or pay periods are never converted.'}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E1E8ED] bg-[#F7F9FB] p-5 shadow-sm sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              {
                id: 'offer',
                title: lang === 'ne' ? 'प्रस्तावपत्र' : 'Offer letter',
                amount: offerAmount,
                setAmount: setOfferAmount,
                currency: offerCurrency,
                setCurrency: setOfferCurrency,
                period: offerPeriod,
                setPeriod: setOfferPeriod,
              },
              {
                id: 'contract',
                title: lang === 'ne' ? 'करारपत्र' : 'Employment contract',
                amount: contractAmount,
                setAmount: setContractAmount,
                currency: contractCurrency,
                setCurrency: setContractCurrency,
                period: contractPeriod,
                setPeriod: setContractPeriod,
              },
            ].map((item) => (
              <fieldset key={item.id} className="space-y-2">
                <legend className="text-sm font-bold text-[#0B252E]">{item.title}</legend>
                <input
                  aria-label={`${item.title} ${lang === 'ne' ? 'तलब' : 'basic pay'}`}
                  inputMode="decimal"
                  placeholder="1200"
                  value={item.amount}
                  onChange={(event) => item.setAmount(event.target.value)}
                  className="min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B252E]"
                />
                <div className="flex gap-2">
                  <select
                    aria-label={`${item.title} currency`}
                    value={item.currency}
                    onChange={(event) => item.setCurrency(event.target.value)}
                    className="min-h-10 flex-1 rounded-lg border border-[#CBD5E1] bg-white px-2 text-sm"
                  >
                    {CURRENCIES.map((currency) => <option key={currency}>{currency}</option>)}
                  </select>
                  <select
                    aria-label={`${item.title} pay period`}
                    value={item.period}
                    onChange={(event) => item.setPeriod(event.target.value)}
                    className="min-h-10 flex-1 rounded-lg border border-[#CBD5E1] bg-white px-2 text-sm"
                  >
                    <option value="monthly">{lang === 'ne' ? 'मासिक' : 'Monthly'}</option>
                    <option value="hourly">{lang === 'ne' ? 'घण्टाको' : 'Hourly'}</option>
                    <option value="uncertain">{lang === 'ne' ? 'अस्पष्ट' : 'Unclear'}</option>
                  </select>
                </div>
              </fieldset>
            ))}
          </div>

          {comparison.status !== 'incomplete' && (
            <div className="mt-4 rounded-xl border border-[#F2D59B] bg-[#FFF9E8] p-3 text-sm font-semibold text-[#744B16]" role="status">
              {comparison.status === 'lower' || comparison.status === 'higher'
                ? lang === 'ne'
                  ? `करारपत्रमा ${comparison.currency} ${comparison.difference.toLocaleString()} ${comparison.status === 'lower' ? 'कम' : 'बढी'} उल्लेख छ।`
                  : `The contract lists ${comparison.currency} ${comparison.difference.toLocaleString()} ${comparison.status === 'lower' ? 'less' : 'more'} per ${periodLabel(comparison.period)}.`
                : comparison.status === 'equal'
                  ? lang === 'ne' ? 'दुवै कागजातमा आधारभूत तलब बराबर छ।' : 'Both documents list the same basic pay.'
                  : comparison.status === 'currency_mismatch'
                    ? lang === 'ne' ? 'मुद्रा फरक छ। तुलना गर्नुअघि एउटै मुद्रा पुष्टि गर्नुहोस्।' : 'Currencies differ. Confirm the written currency; no conversion is applied.'
                    : lang === 'ne' ? 'भुक्तानी अवधि फरक वा अस्पष्ट छ।' : 'Pay periods differ or are unclear.'}
            </div>
          )}

          <button
            type="button"
            onClick={addQuestion}
            disabled={comparison.status === 'incomplete'}
            className="mt-4 min-h-11 rounded-lg bg-[#0D7A7A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#096969] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {lang === 'ne' ? 'यो तलबबारे प्रश्न तयार गर्नुहोस्' : 'Ask a question about this pay'}
          </button>
        </div>
      </div>
    </section>
  );
}
