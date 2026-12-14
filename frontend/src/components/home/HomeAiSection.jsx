import React from 'react';
import { Bot, MessageSquare } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { Reveal } from '../common/MotionPrimitives';

export function HomeAiSection({ onOpenAi }) {
  const { lang } = useI18n();

  return (
    <section className="bg-white border-b border-[#E1E8ED] py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="rounded-2xl bg-gradient-to-r from-[#10263A] to-[#087F83] text-white p-5 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5 shadow-sm">
            <div className="flex items-start sm:items-center gap-4">
              <div className="animate-gentle-bob w-12 h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                <Bot className="w-6 h-6 text-[#5CE1E6]" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg sm:text-xl font-bold text-white">
                  {lang === 'ne'
                    ? 'विदेश रोजगारीबारे प्रश्नहरू छन्?'
                    : 'Have questions about working abroad?'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-200 max-w-2xl leading-relaxed">
                  {lang === 'ne'
                    ? 'अंग्रेजी वा नेपालीमा रोजगार कागजात, DOFE अभिलेख र प्लेटफर्म प्रयोगबारे Ask Dravya AI सँग सोध्नुहोस्।'
                    : 'Ask Dravya AI about employment documents, DOFE records and how to use the platform — in English or Nepali.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenAi}
              className="btn-interactive inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white text-[#10263A] hover:bg-[#EAF7F4] text-sm font-bold shadow-sm shrink-0"
            >
              <MessageSquare className="w-4 h-4 text-[#087F83]" />
              <span>Ask Dravya AI</span>
            </button>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
