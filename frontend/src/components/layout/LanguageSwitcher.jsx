import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';

export function LanguageSwitcher({ className = '' }) {
  const { lang } = useI18n();
  const { updateLanguagePreference } = useAuth();

  return (
    <div
      role="group"
      aria-label={lang === 'ne' ? 'भाषा छान्नुहोस्' : 'Choose language'}
      className={`inline-flex items-center rounded-lg border border-[#E1E8ED] bg-white p-0.5 ${className}`}
    >
      <button
        type="button"
        aria-pressed={lang === 'en'}
        onClick={() => updateLanguagePreference('en')}
        className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
          lang === 'en' ? 'bg-[#10263A] text-white' : 'text-[#64748B] hover:text-[#10263A]'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        aria-pressed={lang === 'ne'}
        onClick={() => updateLanguagePreference('ne')}
        className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
          lang === 'ne' ? 'bg-[#10263A] text-white' : 'text-[#64748B] hover:text-[#10263A]'
        }`}
      >
        नेपाली
      </button>
    </div>
  );
}
