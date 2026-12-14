import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock, Info, Search } from 'lucide-react';
import { searchDofeByLot } from '../../features/dofe/dofeSearchApi';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';

export function HeroSection() {
  const { t, lang } = useI18n();
  const { user } = useAuth();

  const [lotNo, setLotNo] = useState('');
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [searchedLot, setSearchedLot] = useState('');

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
    <section className="bg-white border-b border-[#E1E8ED]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14 grid lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        <div className="lg:col-span-7 space-y-5">
          <h1 className="text-3xl sm:text-4xl font-bold text-[#10263A] leading-tight tracking-tight">
            {t.hero.headline}
          </h1>

          <p className="text-base sm:text-lg text-[#475569] leading-relaxed max-w-2xl">
            {t.hero.subtext}
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              to={user ? '/cases/create' : '/register'}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold transition-colors"
            >
              <span>{lang === 'ne' ? 'मेरा कागजात प्रमाणित गर्नुहोस्' : 'Verify My Documents'}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/references"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#10263A] text-sm font-semibold transition-colors"
            >
              <Search className="w-4 h-4 text-[#087F83]" />
              <span>{lang === 'ne' ? 'DOFE अभिलेख जाँच गर्नुहोस्' : 'Check DOFE Record'}</span>
            </Link>
          </div>

          <div className="flex items-start gap-2 pt-2 text-xs text-[#64748B] max-w-xl">
            <Info className="w-4 h-4 text-[#087F83] shrink-0 mt-0.5" />
            <span>{t.hero.note}</span>
          </div>
        </div>

        {/* 8.3 Quick DOFE Search */}
        <div className="lg:col-span-5">
          <div className="bg-[#F8FAFC] rounded-2xl border border-[#E1E8ED] p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[#10263A]">{t.quickSearch.label}</h2>
              <p className="text-xs text-[#64748B]">{t.quickSearch.helper}</p>
            </div>

            <form onSubmit={handleQuickSearch} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={lotNo}
                onChange={(e) => setLotNo(e.target.value)}
                placeholder={t.quickSearch.placeholder}
                aria-label={t.quickSearch.label}
                className="flex-1 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#10263A] focus:outline-none focus:ring-2 focus:ring-[#087F83]"
              />
              <button
                type="submit"
                disabled={searching}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#10263A] hover:bg-[#1E3A5F] text-white text-sm font-semibold whitespace-nowrap disabled:opacity-60"
              >
                <Search className="w-4 h-4" />
                <span>{searching ? t.quickSearch.searching : t.quickSearch.button}</span>
              </button>
            </form>

            {error && (
              <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
                {error}
              </div>
            )}

            {result !== null && result.length === 0 && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                <div className="font-semibold">Lot #{searchedLot}</div>
                <p className="leading-relaxed">{t.quickSearch.notFound}</p>
              </div>
            )}

            {result && result.length > 0 && (
              <div className="space-y-2.5 pt-1">
                {result.slice(0, 2).map((item) => {
                  const firstJob = item.jobs?.[0];
                  return (
                    <div
                      key={item.lot_no}
                      className="bg-white rounded-xl border border-[#E1E8ED] p-3.5 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#10263A] text-sm">
                          Lot #{item.lot_no}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-[#EAF7F4] text-[#086467] font-semibold">
                          {item.country || 'Country N/A'}
                        </span>
                      </div>
                      <div className="text-[#182532] font-medium">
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
                            {t.quickSearch.retrievedAt}{' '}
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
        </div>
      </div>
    </section>
  );
}
