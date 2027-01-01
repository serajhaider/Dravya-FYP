import { SourceNote } from '../components/LotReview';
import { FeeReview } from '../components/FeeReview';
import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Download, Printer } from 'lucide-react';
import { apiRequest, buildAuthorizedFileUrl } from '../api/client';
import { CaseSubNav } from '../components/CaseSubNav';
import { StatusBadge } from '../components/StatusBadge';
import { useI18n } from '../context/I18nContext';

export function CaseReportPage() {
  const { caseId } = useParams();
  const { t, lang } = useI18n();
  const ne = lang === 'ne';
  const [report, setReport] = useState(null);

  useEffect(() => {
    apiRequest(`/cases/${caseId}/report`).then(setReport);
  }, [caseId]);

  if (!report) return <div className="text-[#64748B]">Preparing report...</div>;

  return (
    <div className="space-y-6 [overflow-wrap:anywhere]">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-[#10263A]">{ne ? 'केसको सारांश' : 'Case Summary Report'}</h1>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#E1E8ED] bg-white text-sm font-semibold text-[#10263A]"
          >
            <Printer className="w-4 h-4" /> {ne ? 'प्रिन्ट गर्नुहोस्' : 'Print Report'}
          </button>
          <a
            href={buildAuthorizedFileUrl(`/cases/${caseId}/report/pdf`)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#087F83] text-white text-sm font-semibold"
          >
            <Download className="w-4 h-4" /> {ne ? 'पीडीएफ डाउनलोड' : 'Download PDF'}
          </a>
        </div>
      </div>

      <CaseSubNav caseId={caseId} />
      <SourceNote data={report} />

      <div className="bg-white rounded-2xl border border-[#E1E8ED] p-6 sm:p-8 space-y-6 shadow-sm">
        <div className="p-4 rounded-xl bg-[#FFF7ED] border border-[#B76A18]/30 text-xs text-[#B76A18] leading-relaxed">
          {report.disclaimer}
        </div>

        <div className="grid sm:grid-cols-2 gap-4 text-sm border-b border-[#E1E8ED] pb-5">
          <div><strong>Case Title:</strong> {report.case.title}</div>
          <div><strong>Destination:</strong> {report.case.destination_country || 'Not specified'}</div>
          <div><strong>Position:</strong> {report.case.job_position || 'Not specified'}</div>
          <div><strong>Employer:</strong> {report.case.employer_name || 'Not specified'}</div>
          <div><strong>DOFE Lot:</strong> {report.dofe_reference ? [report.case.dofe_lot_no, report.dofe_reference.skill_name, report.dofe_reference.retrieved_at].join(' · ') : 'DOFE reference not linked'}</div>
          <div><strong>Generated:</strong> {new Date(report.generated_at).toLocaleString('en-GB', { timeZone: 'Asia/Kathmandu' })} NPT</div>
        </div>

        <div>
          <FeeReview risks={report.payment_summary?.risks} />
          <h2 className="mt-6 text-lg font-bold text-[#10263A] mb-3">{ne ? 'तुलनाको सारांश' : 'Comparison Summary'}</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#E1E8ED] text-xs uppercase text-[#64748B]">
                  <th className="py-2">{ne ? 'सर्त' : 'Condition'}</th>
                  {report.sources?.includes('Offer') && <th className="py-2">{ne ? 'अफर' : 'Offer'}</th>}
                  {report.sources?.includes('Contract') && <th className="py-2">{ne ? 'करार' : 'Contract'}</th>}
                  {report.sources?.includes('DOFE') && <th className="py-2">DOFE</th>}
                  <th className="py-2">{ne ? 'नतिजा' : 'Outcome'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E1E8ED]">
                {report.comparisons.map((c, idx) => (
                  <tr key={idx}>
                    <td className="py-2 font-medium">{t.fields[c.compared_field] || c.compared_field}</td>
                  {report.sources?.includes('Offer') && <td className="py-2">{c.offer_value || (ne ? 'उपलब्ध छैन' : 'Unavailable')}</td>}
                  {report.sources?.includes('Contract') && <td className="py-2">{c.contract_value || (ne ? 'उपलब्ध छैन' : 'Unavailable')}</td>}
                  {report.sources?.includes('DOFE') && <td className="py-2">{c.reference_value || '—'}</td>}
                    <td className="py-2"><StatusBadge status={c.outcome} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <section className="space-y-2 text-sm">
          <h3 className="font-bold text-[#10263A]">{ne ? 'निष्कर्ष र टिप्पणी' : 'Findings and notes'}</h3>
          {report.case.notes && <p>{report.case.notes}</p>}
          {report.findings.map(item => <article key={item.id} className="rounded-xl bg-slate-50 p-3">
            <strong>{item.title} · {item.review_status}</strong>
            <p>{item.description}</p>
            {item.user_notes && <p>{item.user_notes}</p>}
          </article>)}
        </section>
        <div className="pt-4 border-t border-[#E1E8ED] text-sm">
          <h3 className="font-bold text-[#10263A] mb-1">{ne ? 'प्रमाणीकरण सूची' : 'Verification Checklist'}</h3>
          <p className="text-[#64748B]">
            {report.checklist.checked} of {report.checklist.total} items reviewed
          </p>
        </div>
      </div>
    </div>
  );
}
