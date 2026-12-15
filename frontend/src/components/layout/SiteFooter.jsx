import React from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { LanguageSwitcher } from './LanguageSwitcher';

export function SiteFooter() {
  const { t, lang } = useI18n();
  return (
    <footer className="bg-[#0B252E] text-slate-200 border-t border-slate-800">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8 text-sm">
          <div className="space-y-3">
            <div className="flex items-center gap-2 font-bold text-white text-lg">
              <span className="w-8 h-8 rounded-lg bg-[#0D7A7A] text-white flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </span>
              <span>{t.brand}</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{t.footer.disclaimer}</p>
            <LanguageSwitcher />
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {lang === 'ne' ? 'श्रमिक उपकरणहरू' : 'Worker tools'}
            </div>
            <ul className="space-y-1.5 text-xs text-slate-300">
              <li><Link to="/references" className="hover:text-white">{lang === 'ne' ? 'DOFE खोज' : 'DOFE Search'}</Link></li>
              <li><a href="/#expense-calculator" className="hover:text-white">{lang === 'ne' ? 'खर्च हिसाब' : 'Expense Calculator'}</a></li>
              <li><a href="/#pre-departure-checklist" className="hover:text-white">{lang === 'ne' ? '९-बुँदे प्रश्न सूची' : '9-Point Question List'}</a></li>
              <li><Link to="/how-it-works" className="hover:text-white">{lang === 'ne' ? 'कसरी काम गर्छ' : 'How It Works'}</Link></li>
            </ul>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {lang === 'ne' ? 'आधिकारिक सेवाहरू' : 'Official services'}
            </div>
            <ul className="space-y-1.5 text-xs text-slate-300">
              <li>
                <a
                  href="https://foreignjob.dofe.gov.np/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-white"
                >
                  <span>DOFE Foreign Job Portal</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </li>
              <li>
                <a
                  href="https://foreignjob.dofe.gov.np/Home/RecruitmentAgency"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-white"
                >
                  <span>DOFE Recruitment Agencies</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </li>
              <li>
                <a
                  href="https://shramsansar.gov.np/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-white"
                >
                  <span>ShramSansar</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {lang === 'ne' ? 'सहायता' : 'Help'}
            </div>
            <ul className="space-y-1.5 text-xs text-slate-300">
              <li><Link to="/help" className="hover:text-white">{t.footer.help}</Link></li>
              <li><Link to="/contact" className="hover:text-white">{t.footer.contact}</Link></li>
              <li><Link to="/about" className="hover:text-white">{t.footer.about}</Link></li>
              <li><Link to="/privacy" className="hover:text-white">{t.footer.privacy}</Link></li>
              <li><Link to="/terms" className="hover:text-white">{t.footer.terms}</Link></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-700/70 pt-4 flex flex-col sm:flex-row justify-between gap-2 text-xs text-slate-400">
          <span>© {new Date().getFullYear()} {t.brand}</span>
          <span>English / नेपाली</span>
        </div>
      </div>
    </footer>
  );
}
