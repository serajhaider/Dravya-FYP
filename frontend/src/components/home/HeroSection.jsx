import React from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Search,
  ShieldCheck,
} from 'lucide-react';
import nepalHero from '../../assets/nepal-hero.svg';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';

export function HeroSection() {
  const { t } = useI18n();
  const { user } = useAuth();

  return (
    <section className="relative overflow-hidden bg-[#10263A] text-white">
      <img
        src={nepalHero}
        alt="Himalayan peaks and Swayambhunath stupa silhouette at dawn"
        className="absolute inset-0 w-full h-full object-cover object-center opacity-55 select-none pointer-events-none"
      />
      <div
        className="absolute inset-0 bg-gradient-to-br from-[#0B1D2E]/90 via-[#10263A]/82 to-[#087F83]/75"
        aria-hidden="true"
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 grid lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/12 backdrop-blur-sm text-[#EAF7F4] text-xs font-semibold tracking-wide border border-white/20">
            <ShieldCheck className="w-4 h-4 text-[#5CE1E6]" />
            <span>{t.hero.badge}</span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight tracking-tight text-white">
            {t.hero.headline}
          </h1>

          <p className="text-base sm:text-lg text-slate-200 max-w-2xl leading-relaxed">
            {t.hero.subtext}
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              to={user ? '/cases/create' : '/register'}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#087F83] hover:bg-[#099196] text-white font-semibold shadow-lg shadow-black/20 transition-colors"
            >
              <span>{t.hero.primaryCta}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <a
              href="#how-it-works"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white font-semibold backdrop-blur-sm transition-colors"
            >
              {t.hero.secondaryCta}
            </a>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-1">
            <Link
              to="/references"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/8 hover:bg-white/15 border border-white/15 text-xs font-semibold text-slate-100 transition-colors"
            >
              <Search className="w-3.5 h-3.5 text-[#5CE1E6]" />
              <span>{t.hero.searchDofeCta}</span>
            </Link>
            <Link
              to={user ? '/ai' : '/login'}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/8 hover:bg-white/15 border border-white/15 text-xs font-semibold text-slate-100 transition-colors"
            >
              <Bot className="w-3.5 h-3.5 text-[#5CE1E6]" />
              <span>{t.hero.assistantCta}</span>
            </Link>
          </div>

          <div className="pt-2 flex items-center gap-2 text-xs text-slate-300">
            <CheckCircle2 className="w-4 h-4 text-[#5CE1E6] shrink-0" />
            <span>{t.hero.trustIndicator}</span>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="bg-white/97 text-[#182532] rounded-2xl border border-white/40 shadow-2xl p-6 space-y-4">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{t.hero.previewLabel}</span>
            </div>
            <h2 className="text-lg font-bold text-[#10263A]">{t.hero.previewTitle}</h2>

            <div className="space-y-3">
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#F7F9FB] border border-[#E1E8ED]">
                <span className="text-sm text-[#64748B] font-medium">{t.hero.previewOffer}</span>
                <span className="text-base font-bold text-[#10263A]">{t.example.offerVal}</span>
              </div>
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#F7F9FB] border border-[#E1E8ED]">
                <span className="text-sm text-[#64748B] font-medium">{t.hero.previewContract}</span>
                <span className="text-base font-bold text-[#10263A]">{t.example.contractVal}</span>
              </div>
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#FFF6EA] border border-[#F59E0B]/40">
                <span className="text-sm font-semibold text-[#92400E]">{t.hero.previewDiff}</span>
                <span className="text-base font-bold text-[#92400E]">{t.example.diffVal}</span>
              </div>
            </div>

            <p className="text-xs text-[#64748B] leading-relaxed">{t.hero.previewNote}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
