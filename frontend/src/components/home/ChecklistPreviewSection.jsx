import React, { useState } from 'react';
import { Copy, HelpCircle, Printer, RotateCcw } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';

const CHECKLIST_BANK = [
  {
    key: 'job_position',
    labelEn: 'Job position',
    labelNe: 'पद / कामको शीर्षक',
    hintEn: 'Check that the trade or role matches across offer letter, contract, and DOFE lot.',
    hintNe: 'अफर लेटर, करारपत्र र DOFE लटमा पद एउटै छ कि छैन जाँच गर्नुहोस्।',
    qEn: 'What job title, duties and employer will appear in my contract?',
    qNe: 'मेरो करारपत्रमा कुन पद, काम र रोजगारदाताको नाम लेखिन्छ?',
  },
  {
    key: 'basic_salary',
    labelEn: 'Basic salary',
    labelNe: 'आधारभूत तलब',
    hintEn: 'Confirm monthly basic salary and currency separately from allowances.',
    hintNe: 'भत्ता नजोडी मासिक आधारभूत तलब र मुद्रा अलग-अलग पुष्टि गर्नुहोस्।',
    qEn: 'What is my basic monthly salary, in which currency, before allowances?',
    qNe: 'भत्ता नजोडी मेरो मासिक आधारभूत तलब कति हो र कुन मुद्रामा दिइन्छ?',
  },
  {
    key: 'working_hours',
    labelEn: 'Working hours',
    labelNe: 'कार्यघण्टा',
    hintEn: 'Check daily hours and weekly working days.',
    hintNe: 'दैनिक कार्यघण्टा र साप्ताहिक कार्यदिन स्पष्ट छ कि छैन हेर्नुहोस्।',
    qEn: 'How many hours a day and days a week will I work?',
    qNe: 'मैले दिनमा कति घण्टा र हप्तामा कति दिन काम गर्नुपर्छ?',
  },
  {
    key: 'overtime',
    labelEn: 'Overtime',
    labelNe: 'ओभरटाइम',
    hintEn: 'Check whether overtime is paid and how the rate is calculated.',
    hintNe: 'ओभरटाइम रकम कसरी हिसाब गरिन्छ र कहिले दिइन्छ हेर्नुहोस्।',
    qEn: 'How is overtime calculated and paid?',
    qNe: 'ओभरटाइमको रकम कसरी हिसाब गरिन्छ र कसरी दिइन्छ?',
  },
  {
    key: 'accommodation',
    labelEn: 'Accommodation',
    labelNe: 'आवास व्यवस्था',
    hintEn: 'Confirm whether housing is free or deducted from salary.',
    hintNe: 'आवास निःशुल्क हो वा तलबबाट काटिने हो यकिन गर्नुहोस्।',
    qEn: 'Who pays for housing? Will any amount come out of my salary?',
    qNe: 'बस्ने खर्च कसले तिर्छ? मेरो तलबबाट कुनै रकम काटिन्छ?',
  },
  {
    key: 'food_allowance',
    labelEn: 'Food allowance',
    labelNe: 'खाना व्यवस्था',
    hintEn: 'Check if meals or a monthly food allowance are stated in writing.',
    hintNe: 'खाना वा मासिक खाना भत्ता लिखित रूपमा उल्लेख छ कि छैन हेर्नुहोस्।',
    qEn: 'Will I receive meals or an allowance? Where is this written?',
    qNe: 'मैले खाना पाउँछु कि खाना भत्ता? यो कुरा कहाँ लेखिएको छ?',
  },
  {
    key: 'contract_duration',
    labelEn: 'Contract duration',
    labelNe: 'करार अवधि',
    hintEn: 'Confirm start/end dates and renewal terms.',
    hintNe: 'करार सुरु र समाप्त हुने मिति तथा नवीकरण सर्त हेर्नुहोस्।',
    qEn: 'When does the contract start and end?',
    qNe: 'करार कहिले सुरु हुन्छ र कहिले सकिन्छ?',
  },
  {
    key: 'expenses_recorded',
    labelEn: 'Recruitment expenses recorded',
    labelNe: 'भर्ना खर्च रेकर्ड',
    hintEn: 'Keep an itemised receipt for every fee paid.',
    hintNe: 'तिरेको हरेक रकमको विवरणसहितको रसिद सुरक्षित राख्नुहोस्।',
    qEn: 'Can I have an itemised receipt for each amount I paid?',
    qNe: 'मैले तिरेको हरेक रकमको विवरणसहितको रसिद पाउन सक्छु?',
  },
  {
    key: 'dofe_checked',
    labelEn: 'DOFE reference checked',
    labelNe: 'DOFE सन्दर्भ जाँच',
    hintEn: 'Match your offer against the official DOFE lot number and job title.',
    hintNe: 'आफ्नो अफरलाई आधिकारिक DOFE लट नम्बर र पदसँग मिलाएर हेर्नुहोस्।',
    qEn: 'Which DOFE lot number and job title correspond to this offer?',
    qNe: 'यो अफर कुन लट नम्बर र पदसँग सम्बन्धित छ?',
  },
];

export function ChecklistPreviewSection({ extraQuestions = [], onDismissExtra }) {
  const { lang } = useI18n();
  const [checkedKeys, setCheckedKeys] = useState([]);
  const [openHint, setOpenHint] = useState(null);
  const [questionLang, setQuestionLang] = useState(lang === 'ne' ? 'ne' : 'en');
  const [showQuestions, setShowQuestions] = useState(false);
  const [copied, setCopied] = useState(false);
  const [manualCopyText, setManualCopyText] = useState('');

  const checkedCount = checkedKeys.length;
  const uncheckedItems = CHECKLIST_BANK.filter((item) => !checkedKeys.includes(item.key));

  const toggleCheck = (key) => {
    setCheckedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const formatQuestion = (item) => {
    if (questionLang === 'both') return `${item.qEn} / ${item.qNe}`;
    return questionLang === 'ne' ? item.qNe : item.qEn;
  };

  const generatedList = [
    ...uncheckedItems.map((item) => ({ id: item.key, text: formatQuestion(item), isExtra: false })),
    ...extraQuestions
      .filter((q, idx, arr) => arr.indexOf(q) === idx)
      .map((q, idx) => ({ id: `extra-${idx}`, text: q, isExtra: true })),
  ];

  const handleCopy = async () => {
    const text = generatedList.map((q, i) => `${i + 1}. ${q.text}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setManualCopyText('');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setManualCopyText(text);
    }
  };

  const handlePrint = () => {
    setShowQuestions(true);
    setTimeout(() => window.print(), 50);
  };

  const handleReset = () => {
    setCheckedKeys([]);
    setShowQuestions(false);
    setCopied(false);
    setManualCopyText('');
    onDismissExtra?.();
  };

  return (
    <section id="pre-departure-checklist" className="bg-white border-b border-[#E1E8ED] py-12 scroll-mt-20">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 space-y-6">
        <div className="no-print flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-bold text-[#0B252E]">
              {lang === 'ne'
                ? 'हस्ताक्षर गर्नुअघि — प्रश्न सूची बनाउनुहोस्'
                : 'Before I sign — build a recruiter question list'}
            </h2>
            <p className="text-sm text-[#475569]">
              {lang === 'ne'
                ? 'तपाईंले लिखित रूपमा पुष्टि गरिसक्नुभएको बुँदामा चिन्ह लगाउनुहोस्। बाँकीलाई हामी प्रश्न बनाउँछौं।'
                : "Tick what you have confirmed in writing. We'll turn the rest into questions."}
            </p>
          </div>
          <div className="text-sm font-bold text-[#0B252E]">
            {lang === 'ne' ? `${checkedCount} / 9 जाँच गरियो` : `${checkedCount} of 9 checked`}
          </div>
        </div>

        {/* Native progress element */}
        <div className="no-print space-y-2">
          <progress
            value={checkedCount}
            max={9}
            aria-label={lang === 'ne' ? `${checkedCount} / 9 जाँच गरियो` : `${checkedCount} of 9 checked`}
            className="w-full h-2.5 rounded-full overflow-hidden accent-[#0D7A7A]"
          />
          {checkedCount === 9 && (
            <p className="text-sm font-semibold text-[#0D7A7A]">
              {lang === 'ne'
                ? 'तपाईंले सबै ९ वटै बुँदा समीक्षा गर्नुभयो। हस्ताक्षर गर्नुअघि कुनै परिवर्तन भए पुनः जाँच गर्नुहोस्।'
                : 'You’ve reviewed all nine items. Recheck any changes before signing.'}
            </p>
          )}
        </div>

        {/* 9 Checkboxes */}
        <div className="no-print grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {CHECKLIST_BANK.map((item) => {
            const isChecked = checkedKeys.includes(item.key);
            const hintOpen = openHint === item.key;
            return (
              <div
                key={item.key}
                className={`rounded-xl border p-3.5 space-y-2 transition-colors ${
                  isChecked ? 'border-[#0D7A7A] bg-[#EAF7F4]/50' : 'border-[#E1E8ED] bg-[#F7F9FB]/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <label className="flex items-start gap-2.5 cursor-pointer text-sm font-semibold text-[#0B252E] min-h-[24px]">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleCheck(item.key)}
                      className="mt-0.5 w-4 h-4 accent-[#0D7A7A] rounded"
                    />
                    <span>{lang === 'ne' ? item.labelNe : item.labelEn}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setOpenHint(hintOpen ? null : item.key)}
                    aria-label={`Hint for ${item.labelEn}`}
                    className="p-1 text-[#64748B] hover:text-[#0B252E]"
                  >
                    <HelpCircle className="w-4 h-4" />
                  </button>
                </div>
                {hintOpen && (
                  <p className="text-xs text-[#475569] leading-relaxed pl-6">
                    {lang === 'ne' ? item.hintNe : item.hintEn}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="no-print flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowQuestions(true)}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0D7A7A] hover:bg-[#0b6868] text-white text-sm font-semibold"
          >
            {lang === 'ne' ? 'मेरा प्रश्नहरू तयार गर्नुहोस्' : 'Make my question list'}
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-slate-50 text-sm font-semibold text-[#475569]"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{lang === 'ne' ? 'रिसेट गर्नुहोस्' : 'Reset'}</span>
          </button>
        </div>

        {/* Printable / Copyable Question List */}
        {(showQuestions || extraQuestions.length > 0) && (
          <div className="rounded-2xl border border-[#E1E8ED] bg-[#F7F9FB] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-bold text-[#0B252E]">
                {lang === 'ne'
                  ? 'मेरा सोध्नुपर्ने प्रश्नहरू'
                  : 'Questions to ask before signing'}
              </h3>
              <div className="no-print flex flex-wrap items-center gap-2">
                <select
                  aria-label="Question list language"
                  value={questionLang}
                  onChange={(e) => setQuestionLang(e.target.value)}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold"
                >
                  <option value="en">English</option>
                  <option value="ne">नेपाली</option>
                  <option value="both">English + नेपाली</option>
                </select>
                <button
                  type="button"
                  onClick={handleCopy}
                  disabled={generatedList.length === 0}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#CBD5E1] text-xs font-semibold text-[#0B252E] disabled:opacity-50"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copied ? (lang === 'ne' ? 'कपी भयो' : 'Copied') : lang === 'ne' ? 'प्रश्न कपी गर्नुहोस्' : 'Copy questions'}</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  disabled={generatedList.length === 0}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B252E] text-white text-xs font-semibold disabled:opacity-50"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{lang === 'ne' ? 'प्रिन्ट / PDF' : 'Print / Save PDF'}</span>
                </button>
              </div>
            </div>

            {generatedList.length === 0 ? (
              <p className="text-sm text-[#475569]">
                {lang === 'ne'
                  ? 'सबै ९ बुँदा जाँच गरिएका छन्। कुनै प्रश्न बाँकी छैन।'
                  : 'All 9 items are checked. Uncheck any item above to include its question.'}
              </p>
            ) : (
              <ol className="list-decimal pl-5 space-y-2 text-sm text-[#182532]">
                {generatedList.map((q) => (
                  <li key={q.id} className="leading-relaxed">
                    <span>{q.text}</span>
                    {q.isExtra && (
                      <button
                        type="button"
                        onClick={onDismissExtra}
                        className="no-print ml-2 text-xs text-[#64748B] hover:text-[#C44848] underline"
                      >
                        {lang === 'ne' ? 'हटाउनुहोस्' : 'Dismiss'}
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            )}

            {manualCopyText && (
              <div className="no-print space-y-1">
                <label className="text-xs font-semibold text-[#475569]">
                  {lang === 'ne' ? 'तलको पाठ चयन गरी कपी गर्नुहोस्:' : 'Select and copy the questions below:'}
                </label>
                <textarea
                  readOnly
                  rows={4}
                  value={manualCopyText}
                  onFocus={(e) => e.target.select()}
                  className="w-full p-3 rounded-xl border border-[#CBD5E1] bg-white text-xs"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
