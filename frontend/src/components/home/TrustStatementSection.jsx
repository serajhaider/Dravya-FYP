import React from 'react';
import { Eye, HeartHandshake, Lock, ShieldCheck } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';

const PILLAR_ICONS = [Lock, Eye, ShieldCheck, HeartHandshake];

export function TrustStatementSection() {
  const { t } = useI18n();
  const pillars = t.trustStatement?.pillars || [];

  return (
    <section className="bg-[#EAF7F4]/60 border-y border-[#087F83]/15 py-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-8 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#087F83]">
            {t.trustStatement?.eyebrow}
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#10263A]">
            {t.trustStatement?.title}
          </h2>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {pillars.map((p, idx) => {
            const Icon = PILLAR_ICONS[idx % PILLAR_ICONS.length];
            return (
              <div key={p.title} className="bg-white rounded-2xl border border-[#E1E8ED] p-5 space-y-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#EAF7F4] text-[#087F83] flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-[#10263A]">{p.title}</h3>
                <p className="text-xs text-[#64748B] leading-relaxed">{p.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
