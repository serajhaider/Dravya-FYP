import React from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { LanguageSwitcher } from './LanguageSwitcher';

export function SiteFooter() {
  const { t } = useI18n();
  return (
    <footer className="bg-[#10263A] text-slate-200 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 font-bold text-white text-lg">
            <span className="w-8 h-8 rounded-lg bg-[#087F83] text-white flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <span>{t.brand}</span>
          </div>

          <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-300">
            <Link to="/about" className="hover:text-white transition-colors">{t.footer.about}</Link>
            <Link to="/help" className="hover:text-white transition-colors">{t.footer.help}</Link>
            <Link to="/contact" className="hover:text-white transition-colors">{t.footer.contact}</Link>
            <Link to="/privacy" className="hover:text-white transition-colors">{t.footer.privacy}</Link>
            <Link to="/terms" className="hover:text-white transition-colors">{t.footer.terms}</Link>
            <a
              href="https://dofe.gov.np/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[#5CE1E6] hover:underline font-medium"
            >
              <span>{t.footer.officialDofe}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <LanguageSwitcher />
          </nav>
        </div>

        <div className="border-t border-slate-700/70 pt-5 flex flex-col sm:flex-row justify-between gap-2 text-xs text-slate-400">
          <span>{t.footer.disclaimer}</span>
          <span>© {new Date().getFullYear()} {t.brand}</span>
        </div>
      </div>
    </footer>
  );
}
