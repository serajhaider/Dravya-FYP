import React from 'react';
import {
  Bot,
  FileSearch,
  GitCompare,
  Globe,
  Languages,
  Lock,
  MessageSquarePlus,
  Scale,
  UserCheck,
} from 'lucide-react';
import { useI18n } from '../../context/I18nContext';

const FEATURE_ICONS = {
  upload: FileSearch,
  compare: GitCompare,
  mismatch: Scale,
  ai: Bot,
  dofe: Globe,
  bilingual: Languages,
  aiInput: MessageSquarePlus,
  privacy: Lock,
  profile: UserCheck,
};

export function FeatureCards() {
  const { t } = useI18n();

  return (
    <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="max-w-2xl mb-10 space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-[#087F83]">
          {t.features.eyebrow}
        </p>
        <h2 className="text-2xl sm:text-3xl font-bold text-[#10263A]">{t.features.title}</h2>
        <p className="text-sm sm:text-base text-[#64748B]">{t.features.subtitle}</p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {t.features.list.map((feat) => {
          const Icon = FEATURE_ICONS[feat.key] || FileSearch;
          return (
            <div
              key={feat.key}
              className="bg-white rounded-2xl border border-[#E1E8ED] p-6 space-y-3 shadow-sm hover:shadow-md transition-shadow"
            >
              <div className="w-10 h-10 rounded-xl bg-[#EAF7F4] text-[#087F83] flex items-center justify-center">
                <Icon className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-[#10263A]">{feat.title}</h3>
              <p className="text-sm text-[#64748B] leading-relaxed">{feat.desc}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
