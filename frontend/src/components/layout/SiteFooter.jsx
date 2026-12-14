import React from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';

export function SiteFooter() {
  const { t } = useI18n();
  return (
    <footer className="bg-white border-t border-[#E1E8ED] text-[#64748B] mt-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-2 font-bold text-[#10263A]">
            <ShieldCheck className="w-5 h-5 text-[#087F83]" />
            <span>{t.brand}</span>
          </div>

          <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <Link to="/about" className="hover:text-[#10263A]">{t.footer.about}</Link>
            <Link to="/help" className="hover:text-[#10263A]">{t.footer.help}</Link>
            <Link to="/contact" className="hover:text-[#10263A]">{t.footer.contact}</Link>
            <Link to="/privacy" className="hover:text-[#10263A]">{t.footer.privacy}</Link>
            <Link to="/terms" className="hover:text-[#10263A]">{t.footer.terms}</Link>
            <a
              href="https://dofe.gov.np/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[#087F83] hover:underline font-medium"
            >
              <span>{t.footer.officialDofe}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </nav>
        </div>

        <div className="border-t border-[#E1E8ED] pt-4 flex flex-col sm:flex-row justify-between gap-2 text-xs">
          <span>{t.footer.disclaimer}</span>
          <span>© {new Date().getFullYear()} {t.brand}</span>
        </div>
      </div>
    </footer>
  );
}
