import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bot, CheckCircle2, MessageSquare } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';

export function AiAssistantPreviewSection() {
  const { t } = useI18n();
  const { user } = useAuth();

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="grid lg:grid-cols-12 gap-8 items-center bg-gradient-to-br from-[#10263A] to-[#0B4F6C] text-white rounded-3xl p-8 sm:p-10 shadow-xl">
        <div className="lg:col-span-6 space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-[#5CE1E6] text-xs font-semibold">
            <Bot className="w-4 h-4" />
            <span>{t.aiSection?.eyebrow}</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold">{t.aiSection?.title}</h2>
          <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
            {t.aiSection?.subtitle}
          </p>
          <ul className="space-y-2.5">
            {(t.aiSection?.capabilities || []).map((cap) => (
              <li key={cap} className="flex items-start gap-2.5 text-sm text-slate-100">
                <CheckCircle2 className="w-4 h-4 text-[#5CE1E6] shrink-0 mt-0.5" />
                <span>{cap}</span>
              </li>
            ))}
          </ul>
          <div className="pt-2">
            <Link
              to={user ? '/ai' : '/login'}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#087F83] hover:bg-[#099196] text-white text-sm font-semibold transition-colors"
            >
              <span>{t.aiSection?.cta}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="bg-white text-[#182532] rounded-2xl p-5 sm:p-6 space-y-4 shadow-lg">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#EAF7F4] text-[#087F83] flex items-center justify-center shrink-0">
                <MessageSquare className="w-4 h-4" />
              </div>
              <div className="bg-[#F7F9FB] border border-[#E1E8ED] rounded-xl px-4 py-3 text-sm font-medium text-[#10263A]">
                {t.aiSection?.sampleQuestion}
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#10263A] text-white flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="bg-[#EAF7F4]/70 border border-[#087F83]/20 rounded-xl px-4 py-3 text-sm text-[#182532] leading-relaxed">
                {t.aiSection?.sampleAnswer}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
