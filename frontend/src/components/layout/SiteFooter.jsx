import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { LanguageSwitcher } from './LanguageSwitcher';

export function SiteFooter() {
  const { t } = useI18n();
  return (
    <footer className="bg-[#10263A] text-slate-200 mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2 space-y-3">
            <div className="flex items-center gap-2.5 text-white font-bold text-lg">
              <ShieldCheck className="w-6 h-6 text-[#EAF7F4]" />
              <span>{t.brand}</span>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed max-w-md">{t.footer.disclaimer}</p>
            <div className="pt-2">
              <LanguageSwitcher />
            </div>
          </div>

          <div className="space-y-2.5 text-sm">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {t.footer.quickLinks || 'Quick Links'}
            </div>
            <ul className="space-y-2">
              <li><Link to="/" className="hover:text-white">{t.nav.home}</Link></li>
              <li><Link to="/how-it-works" className="hover:text-white">{t.nav.howItWorks}</Link></li>
              <li><Link to="/features" className="hover:text-white">{t.nav.features}</Link></li>
              <li><Link to="/references" className="hover:text-white">{t.nav.references}</Link></li>
              <li><Link to="/about" className="hover:text-white">{t.footer.about}</Link></li>
            </ul>
          </div>

          <div className="space-y-2.5 text-sm">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {t.footer.legal || 'Trust & Support'}
            </div>
            <ul className="space-y-2">
              <li><Link to="/contact" className="hover:text-white">{t.footer.contact}</Link></li>
              <li><Link to="/privacy" className="hover:text-white">{t.footer.privacy}</Link></li>
              <li><Link to="/terms" className="hover:text-white">{t.footer.terms}</Link></li>
              <li><Link to="/help" className="hover:text-white">{t.footer.help}</Link></li>
              <li className="text-xs text-slate-400 pt-1">{t.footer.contactEmail || 'support@dravya.local'}</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-700/70 mt-10 pt-6 text-xs text-slate-400 flex flex-col sm:flex-row justify-between gap-2">
          <span>© {new Date().getFullYear()} {t.footer.copyright || 'Dravya — Independent Foreign Employment Decision-Support Project.'}</span>
          <span>English / नेपाली</span>
        </div>
      </div>
    </footer>
  );
}
