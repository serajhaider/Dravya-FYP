import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useI18n } from '../context/I18nContext';

export function CaseSubNav({ caseId }) {
  const { pathname } = useLocation();
  const { lang } = useI18n();

  const tabs = [
    { path: `/cases/${caseId}`, label: lang === 'ne' ? 'विवरण' : 'Overview', exact: true },
    { path: `/cases/${caseId}/documents`, label: lang === 'ne' ? 'कागजातहरू' : 'Documents' },
    { path: `/cases/${caseId}/extraction`, label: lang === 'ne' ? 'निकालिएका विवरण' : 'Extraction Review' },
    { path: `/cases/${caseId}/comparison`, label: lang === 'ne' ? 'तुलना' : 'Comparison' },
    { path: `/cases/${caseId}/findings`, label: lang === 'ne' ? 'निष्कर्षहरू' : 'Findings' },
    { path: `/cases/${caseId}/references`, label: lang === 'ne' ? 'DOFE सन्दर्भ' : 'DOFE Reference' },
    { path: `/cases/${caseId}/payments`, label: lang === 'ne' ? 'भर्ना खर्च' : 'Payments' },
    { path: `/cases/${caseId}/checklist`, label: lang === 'ne' ? 'जाँचसूची' : 'Checklist' },
    { path: `/cases/${caseId}/report`, label: lang === 'ne' ? 'प्रतिवेदन' : 'Report' },
  ];

  return (
    <nav
      aria-label="Case sections"
      className="no-print flex gap-1.5 overflow-x-auto pb-2 mb-6 border-b border-[#E1E8ED]"
    >
      {tabs.map((tab) => {
        const active = tab.exact ? pathname === tab.path : pathname.startsWith(tab.path);
        return (
          <Link
            key={tab.path}
            to={tab.path}
            className={`whitespace-nowrap px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
              active
                ? 'bg-[#087F83] text-white'
                : 'text-[#64748B] hover:text-[#10263A] hover:bg-white'
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
