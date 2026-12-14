import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  Clock,
  Info,
  Search,
  ShieldCheck,
} from 'lucide-react';
import nepalHero from '../../assets/nepal-hero.svg';
import { searchDofeByLot } from '../../features/dofe/dofeSearchApi';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { AnimatedCounter, usePrefersReducedMotion } from '../common/MotionPrimitives';

export function HeroSection() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const reducedMotion = usePrefersReducedMotion();

  const [lotNo, setLotNo] = useState('');
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [searchedLot, setSearchedLot] = useState('');
  const [parallaxY, setParallaxY] = useState(0);
  const [showScrollCue, setShowScrollCue] = useState(true);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setShowScrollCue(y < 80);
      if (!reducedMotion && y < 700) {
        setParallaxY(Math.min(18, y * 0.04));
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [reducedMotion]);

  const handleQuickSearch = async (e) => {
    e.preventDefault();
    const trimmed = lotNo.trim();
    if (!trimmed) {
      setError(t.quickSearch.emptyError);
      setResult(null);
      return;
    }
    setError('');
    setSearching(true);
    setSearchedLot(trimmed);
    try {
      const items = await searchDofeByLot(trimmed);
      setResult(items);
    } catch (err) {
      setError(err.message || 'Unable to check DOFE record right now.');
      setResult(null);
    } finally {
      setSearching(false);
    }
  };

  return (
    <section className="relative min-h-[100svh] flex flex-col justify-center overflow-hidden bg-[#0B1D2E] text-white pt-20 pb-12">
      {/* Full-bleed Himalaya + Swayambhunath motif with subtle scroll parallax */}
      <img
        src={nepalHero}
        alt="Himalayan peaks and Swayambhunath stupa silhouette at dawn"
        style={reducedMotion ? undefined : { transform: `translate3d(0, ${parallaxY}px, 0) scale(1.04)` }}
        className="absolute inset-0 w-full h-full object-cover object-center opacity-55 select-none pointer-events-none transition-transform duration-150 ease-out"
      />
      <div
        className="absolute inset-0 bg-gradient-to-br from-[#0B1D2E]/90 via-[#10263A]/82 to-[#087F83]/75"
        aria-hidden="true"
      />
      {/* Subtle low-opacity atmospheric drift */}
      <div
        className="animate-ambient-drift absolute -top-24 -right-24 w-96 h-96 rounded-full bg-[#5CE1E6]/10 blur-3xl pointer-events-none"
        aria-hidden="true"
      />

      <div className="relative max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 lg:py-8 grid lg:grid-cols-12 gap-8 items-center">
        {/* Left column: Clear value proposition & primary CTAs */}
        <div className="lg:col-span-7 space-y-5">
          <div
            style={{ animationDelay: '0ms' }}
            className="animate-hero-rise inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-sm text-[#EAF7F4] text-xs font-semibold border border-white/20"
          >
            <ShieldCheck className="w-4 h-4 text-[#5CE1E6]" />
            <span>
              {lang === 'ne'
                ? 'नेपाली श्रमिकहरूका लागि स्वतन्त्र निर्णय-सहायता प्लेटफर्म'
                : 'Independent Decision-Support Platform for Nepali Workers'}
            </span>
          </div>

          <h1
            style={{ animationDelay: '90ms' }}
            className="animate-hero-rise text-3xl sm:text-4xl lg:text-5xl font-bold text-white leading-tight tracking-tight"
          >
            {t.hero.headline}
          </h1>

          <p
            style={{ animationDelay: '180ms' }}
            className="animate-hero-rise text-base sm:text-lg text-slate-200 leading-relaxed max-w-2xl"
          >
            {t.hero.subtext}
          </p>

          <div
            style={{ animationDelay: '260ms' }}
            className="animate-hero-rise flex flex-wrap gap-3 pt-1"
          >
            <Link
              to={user ? '/cases/create' : '/register'}
              className="btn-interactive inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#087F83] hover:bg-[#099196] text-white text-sm font-semibold shadow-lg shadow-black/20"
            >
              <span>{lang === 'ne' ? 'मेरा कागजात प्रमाणित गर्नुहोस्' : 'Verify My Documents'}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/references"
              className="btn-interactive inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-white text-sm font-semibold backdrop-blur-sm"
            >
              <Search className="w-4 h-4 text-[#5CE1E6]" />
              <span>{lang === 'ne' ? 'DOFE अभिलेख जाँच गर्नुहोस्' : 'Check DOFE Record'}</span>
            </Link>
          </div>

          {/* Grounded stat anchor + disclaimer */}
          <div
            style={{ animationDelay: '340ms' }}
            className="animate-hero-rise flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-slate-200"
          >
            <div className="inline-flex items-center gap-2">
              <span className="text-lg font-extrabold text-[#5CE1E6]">
                <AnimatedCounter target={5000} suffix="+" />
              </span>
              <span className="text-slate-300">
                {lang === 'ne' ? 'DOFE लट अभिलेख संकलित' : 'DOFE lots indexed from official portal'}
              </span>
            </div>
            <div className="inline-flex items-center gap-1.5 text-slate-300">
              <Info className="w-3.5 h-3.5 text-[#5CE1E6] shrink-0" />
              <span>
                {lang === 'ne'
                  ? 'स्वतन्त्र प्लेटफर्म — सरकारी वा कानुनी निकाय होइन'
                  : 'Independent tool — not a government or legal authority'}
              </span>
            </div>
          </div>
        </div>

        {/* Right column: Functional Quick DOFE Search + Illustrative Salary Comparison */}
        <div
          style={{ animationDelay: '220ms' }}
          className="animate-hero-rise lg:col-span-5 space-y-4"
        >
          {/* Quick DOFE Search */}
          <div className="bg-white/95 backdrop-blur text-[#182532] rounded-2xl border border-white/40 shadow-2xl p-5 space-y-3">
            <div className="space-y-0.5">
              <h2 className="text-sm font-bold text-[#10263A]">{t.quickSearch.label}</h2>
              <p className="text-xs text-[#64748B]">{t.quickSearch.helper}</p>
            </div>

            <form onSubmit={handleQuickSearch} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={lotNo}
                onChange={(e) => setLotNo(e.target.value)}
                placeholder={t.quickSearch.placeholder}
                aria-label={t.quickSearch.label}
                className="flex-1 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm text-[#10263A] focus:outline-none focus:ring-2 focus:ring-[#087F83]"
              />
              <button
                type="submit"
                disabled={searching}
                className="btn-interactive inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#10263A] hover:bg-[#1E3A5F] text-white text-sm font-semibold whitespace-nowrap disabled:opacity-60"
              >
                <Search className="w-4 h-4" />
                <span>{searching ? t.quickSearch.searching : t.quickSearch.button}</span>
              </button>
            </form>

            {error && (
              <div className="p-2.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#C44848]">
                {error}
              </div>
            )}

            {result !== null && result.length === 0 && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                <div className="font-semibold">Lot #{searchedLot}</div>
                <p className="leading-relaxed">{t.quickSearch.notFound}</p>
              </div>
            )}

            {result && result.length > 0 && (
              <div className="space-y-2 pt-1 max-h-44 overflow-y-auto">
                {result.slice(0, 2).map((item) => {
                  const firstJob = item.jobs?.[0];
                  return (
                    <div
                      key={item.lot_no}
                      className="bg-[#F7F9FB] rounded-xl border border-[#E1E8ED] p-3 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#10263A] text-sm">Lot #{item.lot_no}</span>
                        <span className="px-2 py-0.5 rounded-md bg-[#EAF7F4] text-[#086467] font-semibold">
                          {item.country || 'Country N/A'}
                        </span>
                      </div>
                      <div className="text-[#182532] font-medium truncate">
                        {item.employer_name || 'Employer not specified'}
                      </div>
                      {firstJob && (
                        <div className="text-[#475569]">
                          {firstJob.job_title || 'Role N/A'}
                          {firstJob.salary_text ? ` • ${firstJob.salary_text} ${firstJob.currency || ''}` : ''}
                          {item.jobs?.length > 1 ? ` (+${item.jobs.length - 1} ${t.quickSearch.rolesCount})` : ''}
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E1E8ED] text-[#64748B]">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>
                            {item.collected_at ? new Date(item.collected_at).toLocaleDateString() : 'N/A'}
                          </span>
                        </span>
                        <Link
                          to={`/references/${encodeURIComponent(item.lot_no)}`}
                          className="font-semibold text-[#087F83] hover:underline"
                        >
                          {t.quickSearch.openFull}
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Illustrative Sample Comparison Preview */}
          <div className="bg-white/95 backdrop-blur text-[#182532] rounded-2xl border border-white/40 shadow-xl p-5 space-y-2.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              <span>{t.example.badge}</span>
            </div>
            <div className="space-y-2 text-xs">
              <div
                style={{ animationDelay: '360ms' }}
                className="animate-hero-rise flex items-center justify-between px-3 py-2 rounded-lg bg-[#F7F9FB] border border-[#E1E8ED]"
              >
                <span className="text-[#64748B] font-medium">{t.example.offerLabel}</span>
                <span className="font-bold text-[#10263A]">{t.example.offerVal}</span>
              </div>
              <div
                style={{ animationDelay: '460ms' }}
                className="animate-hero-rise flex items-center justify-between px-3 py-2 rounded-lg bg-[#F7F9FB] border border-[#E1E8ED]"
              >
                <span className="text-[#64748B] font-medium">{t.example.contractLabel}</span>
                <span className="font-bold text-[#10263A]">{t.example.contractVal}</span>
              </div>
              <div
                style={{ animationDelay: '560ms' }}
                className="animate-hero-rise animate-pulse-once flex items-center justify-between px-3 py-2 rounded-lg bg-[#FFF6EA] border border-[#F59E0B]/50"
              >
                <span className="font-semibold text-[#B76A18]">{t.example.diffLabel}</span>
                <span className="font-bold text-[#B76A18]">{t.example.diffVal}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Animated Scroll-Down Affordance */}
      <a
        href="#how-it-works"
        aria-label="Scroll to How It Works"
        className={`relative mx-auto mt-2 inline-flex flex-col items-center gap-1 text-xs text-white/80 hover:text-white transition-opacity duration-300 ${
          showScrollCue ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <span className="animate-gentle-bob w-8 h-8 rounded-full border border-white/25 bg-white/10 flex items-center justify-center">
          <ChevronDown className="w-4 h-4" />
        </span>
      </a>
    </section>
  );
}
