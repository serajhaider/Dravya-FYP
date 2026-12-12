import React from 'react';
import { BookOpen, Building2, HandHeart, HardHat, Users } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';

const AUDIENCE_ICONS = {
  workers: HardHat,
  families: Users,
  ngos: HandHeart,
  researchers: BookOpen,
  stakeholders: Building2,
};

export function AudienceSection() {
  const { t } = useI18n();
  const items = t.audiences?.items || [];

  return (
    <section className="bg-white border-y border-[#E1E8ED] py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-10 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#087F83]">
            {t.audiences?.eyebrow}
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#10263A]">{t.audiences?.title}</h2>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {items.map((item) => {
            const Icon = AUDIENCE_ICONS[item.key] || Users;
            return (
              <div
                key={item.key}
                className="rounded-2xl bg-[#F7F9FB] border border-[#E1E8ED] p-5 space-y-2.5"
              >
                <div className="w-10 h-10 rounded-xl bg-white border border-[#E1E8ED] text-[#087F83] flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-[#10263A]">{item.title}</h3>
                <p className="text-xs text-[#64748B] leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
