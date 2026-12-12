import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';

export function FaqSection() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-12">
      <div>
        <div className="text-center max-w-xl mx-auto mb-8 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#087F83]">
            {t.faq.eyebrow}
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#10263A]">{t.faq.title}</h2>
        </div>

        <div className="space-y-3">
          {t.faq.items.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={item.q}
                className="bg-white rounded-2xl border border-[#E1E8ED] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                  className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 font-semibold text-sm sm:text-base text-[#10263A] hover:bg-[#F7F9FB]"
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
                  <div className="px-6 pb-5 text-sm text-[#64748B] leading-relaxed border-t border-[#E1E8ED]/60 pt-3">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-[#10263A] text-white rounded-3xl p-8 sm:p-10 text-center space-y-4">
        <h2 className="text-2xl font-bold">{t.cta.title}</h2>
        {t.cta.subtitle && (
          <p className="text-sm text-slate-300 max-w-xl mx-auto">{t.cta.subtitle}</p>
        )}
        <div>
          <Link
            to={user ? '/cases/create' : '/register'}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#087F83] hover:bg-[#099196] text-white font-semibold transition-colors"
          >
            <span>{t.cta.button}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
