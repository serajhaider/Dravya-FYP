import React from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { LanguageSwitcher } from './LanguageSwitcher';

export function SiteFooter() {
  const { t, lang } = useI18n();
  return (
    <footer className="bg-[#0B252E] text-slate-200 border-t border-slate-800">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5 sm:space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-5 sm:gap-x-8 text-sm">
          <section className="col-span-2 lg:col-span-1 space-y-2.5 min-w-0">
            <div className="flex items-center gap-2 font-bold text-white text-lg">
              <span className="w-8 h-8 rounded-lg bg-[#0D7A7A] text-white flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </span>
              <span className="truncate">{t.brand}</span>
            </div>
            <p className="max-w-sm text-xs leading-4 text-slate-300">{t.footer.disclaimer}</p>
          </section>

          <section className="min-w-0 space-y-2">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {lang === 'ne' ? 'श्रमिक उपकरणहरू' : 'Worker tools'}
            </h2>
            <ul className="space-y-0.5 text-xs leading-4 text-slate-300">
              <li><Link to="/references" className="break-words hover:text-white">{lang === 'ne' ? 'DOFE खोज' : 'DOFE Search'}</Link></li>
              <li><a href="/#expense-calculator" className="break-words hover:text-white">{lang === 'ne' ? 'खर्च हिसाब' : 'Expense Calculator'}</a></li>
              <li><a href="/#pre-departure-checklist" className="break-words hover:text-white">{lang === 'ne' ? '९-बुँदे प्रश्न सूची' : '9-Point Question List'}</a></li>
              <li><Link to="/how-it-works" className="break-words hover:text-white">{lang === 'ne' ? 'कसरी काम गर्छ' : 'How It Works'}</Link></li>
            </ul>
          </section>

          <section className="min-w-0 space-y-2">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {lang === 'ne' ? 'आधिकारिक सेवाहरू' : 'Official services'}
            </h2>
            <ul className="space-y-0.5 text-xs leading-4 text-slate-300">
              <li>
                <a
                  href="https://foreignjob.dofe.gov.np/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex max-w-full items-start gap-1 break-words hover:text-white"
                >
                  <span>DOFE Foreign Job Portal</span>
                  <ExternalLink className="w-3 h-3 shrink-0 mt-0.5" />
                </a>
              </li>
              <li>
                <a
                  href="https://foreignjob.dofe.gov.np/Home/RecruitmentAgency"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex max-w-full items-start gap-1 break-words hover:text-white"
                >
                  <span>DOFE Recruitment Agencies</span>
                  <ExternalLink className="w-3 h-3 shrink-0 mt-0.5" />
                </a>
              </li>
              <li>
                <a
                  href="https://shramsansar.gov.np/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex max-w-full items-start gap-1 break-words hover:text-white"
                >
                  <span>ShramSansar</span>
                  <ExternalLink className="w-3 h-3 shrink-0 mt-0.5" />
                </a>
              </li>
            </ul>
          </section>

          <section className="min-w-0 space-y-2">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {lang === 'ne' ? 'सहायता' : 'Help'}
            </h2>
            <ul className="space-y-0.5 text-xs leading-4 text-slate-300">
              <li><Link to="/help" className="break-words hover:text-white">{t.footer.help}</Link></li>
              <li><Link to="/contact" className="break-words hover:text-white">{t.footer.contact}</Link></li>
              <li><Link to="/about" className="break-words hover:text-white">{t.footer.about}</Link></li>
              <li><Link to="/privacy" className="break-words hover:text-white">{t.footer.privacy}</Link></li>
              <li><Link to="/terms" className="break-words hover:text-white">{t.footer.terms}</Link></li>
            </ul>
          </section>
        </div>

        <div className="border-t border-slate-700/70 pt-3 flex items-center justify-between gap-3 text-[11px] text-slate-400">
          <span>© {new Date().getFullYear()} {t.brand}</span>
          <LanguageSwitcher className="shrink-0" />
        </div>
      </div>
    </footer>
  );
}
