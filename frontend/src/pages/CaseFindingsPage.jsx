import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Bot, CheckCircle2, ExternalLink, FileText } from 'lucide-react';
import { apiRequest, buildAuthorizedFileUrl } from '../api/client';
import { CaseSubNav } from '../components/CaseSubNav';
import { StatusBadge } from '../components/StatusBadge';

export function CaseFindingsPage() {
  const { caseId } = useParams();
  const [findings, setFindings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest(`/cases/${caseId}/findings`)
      .then(setFindings)
      .finally(() => setLoading(false));
  }, [caseId]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#10263A]">Explainable Findings</h1>
      <CaseSubNav caseId={caseId} />

      {loading ? (
        <div className="text-[#64748B]">Loading findings...</div>
      ) : findings.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E1E8ED] p-8 text-center text-[#64748B]">
          No discrepancy or missing-information findings recorded for this case.
        </div>
      ) : (
        <div className="space-y-4">
          {findings.map((f) => (
            <div key={f.id} className="bg-white rounded-2xl border border-[#E1E8ED] p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 max-w-2xl">
                <div className="flex items-center gap-2.5">
                  <StatusBadge status={f.review_status} />
                  <h2 className="font-bold text-[#10263A]">{f.title}</h2>
                </div>
                <p className="text-sm text-[#64748B] leading-relaxed">{f.description}</p>
              </div>
              <Link
                to={`/cases/${caseId}/findings/${f.id}`}
                className="px-4 py-2 rounded-xl bg-[#EAF7F4] text-[#086467] text-sm font-semibold hover:bg-[#087F83] hover:text-white transition-colors"
              >
                Inspect Evidence →
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function FindingDetailPage() {
  const { caseId, findingId } = useParams();
  const navigate = useNavigate();
  const [finding, setFinding] = useState(null);
  const [notes, setNotes] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  const load = async () => {
    const res = await apiRequest(`/cases/${caseId}/findings/${findingId}`);
    setFinding(res);
    setNotes(res.user_notes || '');
  };

  useEffect(() => {
    load();
  }, [caseId, findingId]);

  const handleMarkReviewed = async (statusVal = 'reviewed') => {
    setSavedMsg('');
    await apiRequest(`/cases/${caseId}/findings/${findingId}`, {
      method: 'PATCH',
      body: JSON.stringify({ review_status: statusVal, user_notes: notes }),
    });
    setSavedMsg('Finding review status saved.');
    load();
  };

  if (!finding) return <div className="text-[#64748B]">Loading finding details...</div>;

  const ev = finding.evidence_json || {};
  const comp = finding.comparison || {};

  return (
    <div className="max-w-4xl space-y-6">
      <Link to={`/cases/${caseId}/findings`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#087F83]">
        <ArrowLeft className="w-4 h-4" /> Back to Findings
      </Link>

      <div className="bg-white rounded-2xl border border-[#E1E8ED] p-6 space-y-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E1E8ED] pb-4">
          <div>
            <span className="text-xs font-semibold uppercase text-[#64748B]">
              Condition: {comp.compared_field?.replace('_', ' ')}
            </span>
            <h1 className="text-2xl font-bold text-[#10263A] mt-0.5">{finding.title}</h1>
          </div>
          <StatusBadge status={finding.review_status} />
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-[#F7F9FB] border border-[#E1E8ED]">
            <div className="text-xs text-[#64748B]">Offer Letter Value</div>
            <div className="font-bold text-[#10263A] mt-1">{comp.offer_value || 'Missing'}</div>
            {ev.offer_document?.source_location && (
              <div className="text-[11px] text-[#64748B] mt-1">{ev.offer_document.source_location}</div>
            )}
          </div>
          <div className="p-4 rounded-xl bg-[#F7F9FB] border border-[#E1E8ED]">
            <div className="text-xs text-[#64748B]">Contract Value</div>
            <div className="font-bold text-[#10263A] mt-1">{comp.contract_value || 'Missing'}</div>
            {ev.contract_document?.source_location && (
              <div className="text-[11px] text-[#64748B] mt-1">{ev.contract_document.source_location}</div>
            )}
          </div>
          <div className="p-4 rounded-xl bg-[#EAF7F4] border border-[#087F83]/20">
            <div className="text-xs text-[#086467]">DOFE Reference Value</div>
            <div className="font-bold text-[#10263A] mt-1">{comp.reference_value || 'Not linked'}</div>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#F7F9FB] border border-[#E1E8ED]">
          <div className="text-xs font-semibold uppercase text-[#64748B] mb-1">Explanation</div>
          <p className="text-sm text-[#182532] leading-relaxed">{finding.description}</p>
        </div>

        {/* Evidence Action Buttons */}
        <div className="flex flex-wrap gap-2.5">
          {ev.offer_document && (
            <a
              href={buildAuthorizedFileUrl(`/documents/${ev.offer_document.document_id}/download?inline=true`)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E1E8ED] text-xs font-semibold text-[#10263A] hover:bg-[#F7F9FB]"
            >
              <FileText className="w-4 h-4 text-[#087F83]" /> View Offer Letter
            </a>
          )}
          {ev.contract_document && (
            <a
              href={buildAuthorizedFileUrl(`/documents/${ev.contract_document.document_id}/download?inline=true`)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E1E8ED] text-xs font-semibold text-[#10263A] hover:bg-[#F7F9FB]"
            >
              <FileText className="w-4 h-4 text-[#087F83]" /> View Contract
            </a>
          )}
          {ev.dofe_reference?.lot_no && (
            <Link
              to={`/references/${ev.dofe_reference.lot_no}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E1E8ED] text-xs font-semibold text-[#10263A] hover:bg-[#F7F9FB]"
            >
              <ExternalLink className="w-4 h-4 text-[#087F83]" /> View DOFE Reference
            </Link>
          )}
          <button
            type="button"
            onClick={() => navigate(`/ai?caseId=${caseId}&q=${encodeURIComponent(`Explain finding: ${finding.title}`)}`)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EAF7F4] text-xs font-semibold text-[#086467]"
          >
            <Bot className="w-4 h-4" /> Ask Dravya AI
          </button>
        </div>

        <div className="pt-4 border-t border-[#E1E8ED] space-y-3">
          <label className="block text-sm font-medium text-[#10263A]">Your Notes</label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Record what the employer or agency clarified..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] text-sm"
          />
          {savedMsg && <div className="text-sm text-[#23836B] font-medium">{savedMsg}</div>}
          <button
            type="button"
            onClick={() => handleMarkReviewed('reviewed')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold"
          >
            <CheckCircle2 className="w-4 h-4" /> Mark Reviewed
          </button>
        </div>
      </div>
    </div>
  );
}
