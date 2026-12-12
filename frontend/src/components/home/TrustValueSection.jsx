import React from 'react';
import {
  FileCheck2,
  GitCompare,
  Globe,
  Languages,
  Lock,
  MessageSquareHeart,
} from 'lucide-react';
import { useI18n } from '../../context/I18nContext';

const ICONS = {
  clarity: FileCheck2,
  discrepancy: GitCompare,
  workerFirst: MessageSquareHeart,
  dofe: Globe,
  privacy: Lock,
  bilingual: Languages,
};

export function TrustValueSection() {
  const { t } = useI18n();
  const cards = t.trust.cards || [];

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="max-w-2xl mb-10 space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-[#087F83]">
          {t.trust.eyebrow}
        </p>
        <h2 className="text-2xl sm:text-3xl font-bold text-[#10263A]">{t.trust.title}</h2>
        <p className="text-sm sm:text-base text-[#64748B] leading-relaxed">{t.trust.subtitle}</p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {cards.map((card) => {
          const Icon = ICONS[card.key] || FileCheck2;
          return (
            <div
              key={card.key}
              className="bg-white rounded-2xl border border-[#E1E8ED] p-6 shadow-sm hover:shadow-md transition-shadow space-y-3"
            >
              <div className="w-11 h-11 rounded-xl bg-[#EAF7F4] text-[#087F83] flex items-center justify-center">
                <Icon className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-[#10263A]">{card.title}</h3>
              <p className="text-sm text-[#64748B] leading-relaxed">{card.desc}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
