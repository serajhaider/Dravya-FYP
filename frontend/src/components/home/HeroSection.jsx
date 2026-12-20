import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Search } from 'lucide-react';
import pokharaWide from '../../assets/dravya-pokhara-wide.webp';
import pokharaMobile from '../../assets/dravya-pokhara-mobile.webp';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';

export function HeroSection({ onCheckDofeClick }) {
  const { user } = useAuth();
  const { lang } = useI18n();
  const verifyTarget = user ? '/cases/create' : '/login?next=%2Fcases%2Fcreate';

  return (
    <section className="relative isolate flex min-h-[520px] items-center overflow-hidden bg-[#0B252E] text-white sm:min-h-[590px] lg:min-h-[min(74vh,760px)]">
      <picture aria-hidden="true" className="pointer-events-none absolute inset-0">
        <source media="(max-width: 767px)" srcSet={pokharaMobile} />
        <img
          src={pokharaWide}
          alt=""
          fetchPriority="high"
          className="h-full w-full object-cover object-[58%_46%]"
        />
      </picture>
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(90deg,rgba(11,37,46,0.96)_0%,rgba(11,37,46,0.86)_42%,rgba(15,52,67,0.35)_100%)]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#0B252E]/55 via-transparent to-[#0B252E]/10"
      />

      <div className="relative mx-auto w-full max-w-[1320px] px-5 py-16 sm:px-8 sm:py-20 lg:px-12">
        <div className="max-w-[740px] motion-safe:animate-[fade-in-up_.6s_ease-out_both]">
          <div className="mb-5 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.16em] text-[#B8EEE4] sm:text-sm">
            <span className="h-0.5 w-10 bg-[#7DE2CF]" />
            {lang === 'ne' ? 'वैदेशिक रोजगारीमा जाने नेपालीका लागि' : 'For Nepali workers going abroad'}
          </div>
          <h1 className="text-[clamp(2.15rem,5.1vw,4.75rem)] font-extrabold leading-[1.08] tracking-tight">
            <span className="block">
              {lang === 'ne' ? 'प्रस्तावपत्र जाँच्नुहोस्।' : 'Check your offer.'}
            </span>
            <span className="mt-1 block text-[#7DE2CF]">
              {lang === 'ne' ? 'करारपत्रसँग दाँज्नुहोस्।' : 'Compare your contract.'}
            </span>
          </h1>
          <p className="mt-6 max-w-[620px] text-base leading-relaxed text-white/90 sm:text-lg lg:text-xl">
            {lang === 'ne'
              ? 'तलब, काम गर्ने समय र सुविधाहरू तुलना गर्नुहोस्। हस्ताक्षर गर्नुअघि वैदेशिक रोजगार विभागको अभिलेख जाँच्नुहोस्।'
              : 'Compare pay, working hours and benefits. Check the DOFE record before you sign.'}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onCheckDofeClick}
              className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#0D7A7A] px-5 py-3 text-sm font-bold text-white shadow-lg transition-colors hover:bg-[#096969] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Search className="h-4 w-4" />
              {lang === 'ne' ? 'DOFE अभिलेख जाँच्नुहोस्' : 'Check DOFE Record'}
            </button>
            <Link
              to={verifyTarget}
              className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/80 bg-white/10 px-5 py-3 text-sm font-bold text-white backdrop-blur-sm transition-colors hover:bg-white hover:text-[#0B252E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              {lang === 'ne' ? 'मेरा कागजात जाँच्नुहोस्' : 'Verify My Documents'}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
