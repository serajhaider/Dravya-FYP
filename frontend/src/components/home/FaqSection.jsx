import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';

export function FaqSection() {
  const { t } = useI18n();
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <h2 className="text-xl sm:text-2xl font-bold text-[#10263A] mb-5">{t.faq.title}</h2>
      <div className="space-y-2.5">
        {t.faq.items.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div key={item.q} className="bg-white rounded-xl border border-[#E1E8ED] overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                className="w-full px-5 py-3.5 text-left flex items-center justify-between gap-4 font-semibold text-sm text-[#10263A] hover:bg-[#F8FAFC]"
                aria-expanded={isOpen}
              >
                <span>{item.q}</span>
                <ChevronDown
                  className={`w-4 h-4 text-[#64748B] shrink-0 transition-transform ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {isOpen && (
                <div className="px-5 pb-4 text-sm text-[#475569] leading-relaxed border-t border-[#E1E8ED]/60 pt-3">
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
