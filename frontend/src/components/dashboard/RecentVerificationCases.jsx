import React from 'react';
import { Link } from 'react-router-dom';
import { PlusCircle } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { StatusBadge } from '../StatusBadge';

export function RecentVerificationCases({ cases }) {
  const { t } = useI18n();
  const list = cases || [];

  return (
    <section className="bg-white rounded-2xl border border-[#E1E8ED] p-6 shadow-sm space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-[#10263A]">{t.dashboard.recentCases}</h2>
        <Link to="/cases" className="text-sm font-semibold text-[#087F83] hover:underline">
          {t.dashboard.myCasesBtn}
        </Link>
      </div>

      {list.length === 0 ? (
        <div className="p-8 text-center rounded-xl bg-[#F7F9FB] border border-[#E1E8ED] space-y-3">
          <p className="font-semibold text-[#10263A]">{t.dashboard.noCases}</p>
          <p className="text-xs text-[#64748B] max-w-md mx-auto">{t.dashboard.noCasesDesc}</p>
          <Link
            to="/cases/create"
            className="btn-interactive inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#087F83] text-white text-sm font-semibold"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{t.dashboard.newCase}</span>
          </Link>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto rounded-xl border border-[#E1E8ED]">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F7F9FB] border-b border-[#E1E8ED] text-xs font-semibold uppercase text-[#64748B]">
                  <th className="py-3 px-4">{t.dashboard.columns?.title}</th>
                  <th className="py-3 px-4">{t.dashboard.columns?.country}</th>
                  <th className="py-3 px-4">{t.dashboard.columns?.employer}</th>
                  <th className="py-3 px-4">{t.dashboard.columns?.position}</th>
                  <th className="py-3 px-4">{t.dashboard.columns?.updated}</th>
                  <th className="py-3 px-4">{t.dashboard.columns?.status}</th>
                  <th className="py-3 px-4 text-right">{t.dashboard.columns?.action}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E1E8ED]">
                {list.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F7F9FB]/70">
                    <td className="py-3 px-4 font-semibold text-[#10263A]">{item.title}</td>
                    <td className="py-3 px-4 text-[#475569]">{item.destination_country || '—'}</td>
                    <td className="py-3 px-4 text-[#475569]">{item.employer_name || '—'}</td>
                    <td className="py-3 px-4 text-[#475569]">{item.job_position || '—'}</td>
                    <td className="py-3 px-4 text-xs text-[#64748B]">
                      {item.updated_at ? new Date(item.updated_at).toLocaleDateString() : '—'}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        to={`/cases/${item.id}`}
                        className="inline-flex px-3 py-1.5 rounded-lg bg-[#EAF7F4] hover:bg-[#087F83] text-[#086467] hover:text-white text-xs font-semibold transition-colors"
                      >
                        {t.dashboard.continueReview}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {list.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[#E1E8ED] p-4 space-y-2.5 bg-[#F7F9FB]/50"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-[#10263A]">{item.title}</div>
                  <StatusBadge status={item.status} />
                </div>
                <div className="text-xs text-[#64748B] space-y-0.5">
                  <div>
                    {item.destination_country || '—'} • {item.job_position || '—'}
                  </div>
                  {item.employer_name && <div>{item.employer_name}</div>}
                  <div>
                    {item.updated_at ? new Date(item.updated_at).toLocaleDateString() : '—'}
                  </div>
                </div>
                <Link
                  to={`/cases/${item.id}`}
                  className="inline-flex px-3.5 py-2 rounded-lg bg-[#087F83] text-white text-xs font-semibold"
                >
                  {t.dashboard.continueReview}
                </Link>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
