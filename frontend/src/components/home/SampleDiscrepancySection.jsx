import React from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';

const TONE_BADGE = {
  ok: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
  warn: 'bg-[#FFF6EA] text-[#92400E] border-[#FDE68A]',
  danger: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
};

export function SampleDiscrepancySection() {
  const { t } = useI18n();
  const rows = t.example.rows || [];

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
      <div className="bg-white rounded-3xl border border-[#E1E8ED] shadow-sm p-6 sm:p-10 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>{t.example.badge}</span>
            </span>
            <h2 className="text-2xl font-bold text-[#10263A]">{t.example.title}</h2>
            <p className="text-sm text-[#64748B] leading-relaxed">{t.example.subtitle}</p>
          </div>

          <div className="inline-flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] shrink-0">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            <div>
              <div className="text-[11px] uppercase tracking-wider font-semibold">
                {t.example.riskLabel}
              </div>
              <div className="text-sm font-bold">{t.example.riskValue}</div>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-[#E1E8ED]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F7F9FB] border-b border-[#E1E8ED] text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                <th className="py-3.5 px-4">{t.example.columns?.condition}</th>
                <th className="py-3.5 px-4">{t.example.columns?.offer}</th>
                <th className="py-3.5 px-4">{t.example.columns?.contract}</th>
                <th className="py-3.5 px-4">{t.example.columns?.status}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E1E8ED] text-sm">
              {rows.map((row) => (
                <tr key={row.field} className="hover:bg-[#F7F9FB]/60">
                  <td className="py-3.5 px-4 font-semibold text-[#10263A]">{row.field}</td>
                  <td className="py-3.5 px-4 text-[#182532]">{row.offer}</td>
                  <td className="py-3.5 px-4 text-[#182532]">{row.contract}</td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold ${
                        TONE_BADGE[row.tone] || TONE_BADGE.warn
                      }`}
                    >
                      {row.tone === 'ok' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      )}
                      <span>{row.status}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="text-xs text-[#64748B] leading-relaxed">{t.example.note}</p>
      </div>
    </section>
  );
}
