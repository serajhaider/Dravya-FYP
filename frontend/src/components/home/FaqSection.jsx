import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { Reveal } from '../common/MotionPrimitives';

export function FaqSection() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <section className="bg-white py-14">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <Reveal>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#10263A] mb-5">{t.faq.title}</h2>
            <div className="space-y-2.5">
              {t.faq.items.map((item, idx) => {
                const isOpen = openIndex === idx;
                return (
                  <div
                    key={item.q}
                    className="bg-[#F7F9FB] rounded-xl border border-[#E1E8ED] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                      className="w-full px-5 py-3.5 text-left flex items-center justify-between gap-4 font-semibold text-sm text-[#10263A] hover:bg-[#EAF7F4]/40 transition-colors"
                      aria-expanded={isOpen}
                    >
                      <span>{item.q}</span>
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
                        <div className="px-5 pb-4 text-sm text-[#475569] leading-relaxed border-t border-[#E1E8ED]/60 pt-3">
                          {item.a}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </Reveal>

        <Reveal delay={100}>
          <div className="bg-gradient-to-br from-[#10263A] to-[#087F83] text-white rounded-2xl p-8 text-center space-y-4 shadow-lg">
            <h2 className="text-xl sm:text-2xl font-bold">
              {lang === 'ne'
                ? 'आफ्नो रोजगार अफर अझ स्पष्टताका साथ जाँच गर्नुहोस्।'
                : 'Create your first verification case.'}
            </h2>
            <p className="text-sm text-slate-200 max-w-xl mx-auto">
              {lang === 'ne'
                ? 'निःशुल्क खाता बनाउनुहोस्, कागजात सुरक्षित अपलोड गर्नुहोस् र निर्णयअघि हरेक सर्त बुझ्नुहोस्।'
                : 'Upload your offer letter and contract privately, compare every condition, and check available DOFE records.'}
            </p>
            <div>
              <Link
                to={user ? '/cases/create' : '/register'}
                className="btn-interactive inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white text-[#10263A] hover:bg-[#EAF7F4] text-sm font-bold shadow-sm"
              >
                <span>
                  {lang === 'ne' ? 'प्रमाणीकरण सुरु गर्नुहोस्' : 'Verify My Documents'}
                </span>
                <ArrowRight className="w-4 h-4 text-[#087F83]" />
              </Link>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
