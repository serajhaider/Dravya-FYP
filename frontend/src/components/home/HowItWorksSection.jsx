import React from 'react';
import { useI18n } from '../../context/I18nContext';

export function HowItWorksSection() {
  const { t } = useI18n();

  return (
    <section id="how-it-works" className="bg-white border-y border-[#E1E8ED] py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-10 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#087F83]">
            {t.howItWorks.eyebrow}
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#10263A]">{t.howItWorks.title}</h2>
          <p className="text-sm sm:text-base text-[#64748B] leading-relaxed">
            {t.howItWorks.subtitle}
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {t.howItWorks.steps.map((step, i) => (
            <div
              key={step.title}
              className="rounded-2xl bg-[#F7F9FB] border border-[#E1E8ED] p-6 space-y-3 hover:border-[#087F83]/40 transition-colors"
            >
              <div className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#10263A] text-white text-sm font-bold">
                {i + 1}
              </div>
              <h3 className="text-base font-bold text-[#10263A]">{step.title}</h3>
              <p className="text-sm text-[#64748B] leading-relaxed">{step.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
