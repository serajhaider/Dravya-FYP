import React, { useState } from 'react';
import { CheckSquare, ChevronDown } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { Reveal } from '../common/MotionPrimitives';

export function ChecklistPreviewSection() {
  const { t } = useI18n();
  const items = t.checklistPreview?.items || [];
  const [selectedIdx, setSelectedIdx] = useState(0);

  return (
    <section className="bg-[#F7F9FB] bg-dot-grid border-b border-[#E1E8ED] py-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="bg-white rounded-2xl border border-[#E1E8ED] shadow-sm p-6 sm:p-8 space-y-6">
            <div className="max-w-2xl space-y-1.5">
              <h2 className="text-xl sm:text-2xl font-bold text-[#10263A]">
                {t.checklistPreview?.heading}
              </h2>
              <p className="text-sm text-[#64748B]">{t.checklistPreview?.subtitle}</p>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {items.map((item, idx) => {
                const isOpen = selectedIdx === idx;
                return (
                  <div
                    key={item.title}
                    className={`rounded-xl border transition-all duration-200 ${
                      isOpen
                        ? 'border-[#087F83] bg-[#EAF7F4]/40 shadow-sm'
                        : 'border-[#E1E8ED] bg-white hover:border-[#087F83]/40'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedIdx(isOpen ? -1 : idx)}
                      aria-expanded={isOpen}
                      className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left"
                    >
                      <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#10263A]">
                        <CheckSquare className="w-4 h-4 text-[#087F83] shrink-0" />
                        <span>{item.title}</span>
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#64748B] shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <div
                      className={`grid transition-all duration-200 ease-out ${
                        isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <p className="px-4 pb-3.5 text-xs text-[#475569] leading-relaxed">
                          {item.detail}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
