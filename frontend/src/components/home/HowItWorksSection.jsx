import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckSquare, FileText, Receipt, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { Reveal } from '../common/MotionPrimitives';

export function HowItWorksSection({ onFocusSearch, onFocusExpense, onFocusChecklist }) {
  const { lang } = useI18n();
  const { user } = useAuth();

  const stages =
    lang === 'ne'
      ? [
          {
            stage: 'अपलोड',
            steps: [
              { num: 1, text: 'निजी केसमा आफ्नो अफर लेटर र करारपत्र अपलोड गर्नुहोस्।' },
              { num: 2, text: 'पृष्ठअनुसार निकालिएका सर्तहरू समीक्षा र सुधार गर्नुहोस्।' },
            ],
          },
          {
            stage: 'तुलना',
            steps: [
              { num: 3, text: 'अफर लेटर र करारपत्रका सर्तहरू सँगै राखेर तुलना गर्नुहोस्।' },
              { num: 4, text: 'प्रमाण हेर्न फरक परेका र छुटेका विवरण खोल्नुहोस्।' },
            ],
          },
          {
            stage: 'समीक्षा',
            steps: [
              { num: 5, text: 'सही DOFE लट र पद छानेर सन्दर्भसँग तुलना समीक्षा गर्नुहोस्।' },
              { num: 6, text: 'प्रश्न सूची तयार गर्नुहोस् वा Ask Dravya AI बाट बुझ्नुहोस्।' },
            ],
          },
        ]
      : [
          {
            stage: 'Upload',
            steps: [
              { num: 1, text: 'Upload your offer letter and contract in a private case.' },
              { num: 2, text: 'Review and correct extracted terms against the pages.' },
            ],
          },
          {
            stage: 'Compare',
            steps: [
              { num: 3, text: 'Compare the offer and contract side by side.' },
              { num: 4, text: 'Open differences and missing terms to see the evidence.' },
            ],
          },
          {
            stage: 'Review',
            steps: [
              { num: 5, text: 'Choose the correct DOFE lot and role, then review the comparison with that reference.' },
              { num: 6, text: 'Prepare questions or use Ask Dravya AI to clarify a term from your own case.' },
            ],
          },
        ];

  const verifyTarget = user ? '/cases/create' : '/register?next=%2Fcases%2Fcreate';

  return (
    <section id="how-it-works" className="bg-white border-b border-[#E1E8ED] py-12 scroll-mt-20">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 space-y-10">
        <Reveal>
          <div className="space-y-6">
            <h2 className="text-xl sm:text-2xl font-bold text-[#0B252E]">
              {lang === 'ne' ? 'द्रव्यले कसरी काम गर्छ' : 'How Dravya Works'}
            </h2>

            <div className="grid md:grid-cols-3 gap-5">
              {stages.map((group) => (
                <div
                  key={group.stage}
                  className="rounded-2xl bg-[#F7F9FB] border border-[#E1E8ED] p-5 space-y-4"
                >
                  <div className="text-xs font-bold uppercase tracking-wider text-[#0D7A7A]">
                    {group.stage}
                  </div>
                  <ol className="space-y-3">
                    {group.steps.map((s) => (
                      <li key={s.num} className="flex items-start gap-3 text-sm text-[#182532]">
                        <span className="w-6 h-6 rounded-full bg-[#0B252E] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                          {s.num}
                        </span>
                        <span className="leading-relaxed">{s.text}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          </div>
        </Reveal>

        {/* Merged Core Verification Tools */}
        <Reveal delay={80}>
          <div className="space-y-4">
            <h3 className="text-lg font-bold text-[#0B252E]">
              {lang === 'ne' ? 'मुख्य प्रमाणीकरण उपकरणहरू' : 'Core Verification Tools'}
            </h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <button
                type="button"
                onClick={onFocusSearch}
                className="min-h-[44px] text-left rounded-xl border border-[#E1E8ED] bg-white hover:border-[#0D7A7A] p-4 flex items-center justify-between gap-3 transition-colors"
              >
                <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#0B252E]">
                  <Search className="w-4 h-4 text-[#0D7A7A] shrink-0" />
                  <span>{lang === 'ne' ? 'मसँग लट नम्बर छ' : 'I have a lot number'}</span>
                </span>
                <ArrowRight className="w-4 h-4 text-[#64748B] shrink-0" />
              </button>

              <Link
                to={verifyTarget}
                className="min-h-[44px] rounded-xl border border-[#E1E8ED] bg-white hover:border-[#0D7A7A] p-4 flex items-center justify-between gap-3 transition-colors"
              >
                <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#0B252E]">
                  <FileText className="w-4 h-4 text-[#0D7A7A] shrink-0" />
                  <span>{lang === 'ne' ? 'मसँग दुई कागजात छन्' : 'I have two documents'}</span>
                </span>
                <ArrowRight className="w-4 h-4 text-[#64748B] shrink-0" />
              </Link>

              <button
                type="button"
                onClick={onFocusExpense}
                className="min-h-[44px] text-left rounded-xl border border-[#E1E8ED] bg-white hover:border-[#0D7A7A] p-4 flex items-center justify-between gap-3 transition-colors"
              >
                <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#0B252E]">
                  <Receipt className="w-4 h-4 text-[#0D7A7A] shrink-0" />
                  <span>{lang === 'ne' ? 'मसँग रसिदहरू छन्' : 'I have receipts'}</span>
                </span>
                <ArrowRight className="w-4 h-4 text-[#64748B] shrink-0" />
              </button>

              <button
                type="button"
                onClick={onFocusChecklist}
                className="min-h-[44px] text-left rounded-xl border border-[#E1E8ED] bg-white hover:border-[#0D7A7A] p-4 flex items-center justify-between gap-3 transition-colors"
              >
                <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#0B252E]">
                  <CheckSquare className="w-4 h-4 text-[#0D7A7A] shrink-0" />
                  <span>{lang === 'ne' ? 'म अरूलाई सघाउँदै छु' : "I'm helping someone"}</span>
                </span>
                <ArrowRight className="w-4 h-4 text-[#64748B] shrink-0" />
              </button>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
