import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Globe, Search } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';

export function DofeSearchPreviewSection() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [lotNo, setLotNo] = useState('');
  const [country, setCountry] = useState('');
  const [keyword, setKeyword] = useState('');

  const handleSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (lotNo.trim()) params.set('lot_no', lotNo.trim());
    if (country.trim()) params.set('country', country.trim());
    if (keyword.trim()) params.set('q', keyword.trim());
    navigate(`/references${params.toString() ? `?${params.toString()}` : ''}`);
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
      <div className="bg-white rounded-3xl border border-[#E1E8ED] shadow-sm p-6 sm:p-10 space-y-6">
        <div className="max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#087F83]">
            <Globe className="w-4 h-4" />
            <span>{t.dofePreview?.eyebrow}</span>
          </div>
          <h2 className="text-2xl font-bold text-[#10263A]">{t.dofePreview?.title}</h2>
          <p className="text-sm text-[#64748B]">{t.dofePreview?.subtitle}</p>
        </div>

        <form onSubmit={handleSearch} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            value={lotNo}
            onChange={(e) => setLotNo(e.target.value)}
            placeholder={t.dofePreview?.lotPlaceholder}
            className="rounded-xl border border-[#E1E8ED] px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#087F83]"
          />
          <input
            type="text"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            placeholder={t.dofePreview?.countryPlaceholder}
            className="rounded-xl border border-[#E1E8ED] px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#087F83]"
          />
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder={t.dofePreview?.keywordPlaceholder}
            className="rounded-xl border border-[#E1E8ED] px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#087F83]"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#10263A] hover:bg-[#193855] text-white px-5 py-3 text-sm font-semibold transition-colors"
          >
            <Search className="w-4 h-4" />
            <span>{t.dofePreview?.searchBtn}</span>
          </button>
        </form>

        <p className="text-xs text-[#64748B]">{t.dofePreview?.sampleNote}</p>
      </div>
    </section>
  );
}
