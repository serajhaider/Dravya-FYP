import { LotReview } from '../components/LotReview';
import { useI18n } from '../context/I18nContext';
import React, { useEffect, useRef, useState } from 'react';
import { Link, useOutletContext, useParams } from 'react-router-dom';
import { Bot, Download, Eye, FileText, Trash2, UploadCloud } from 'lucide-react';
import { apiRequest, buildAuthorizedFileUrl } from '../api/client';
import { CaseSubNav } from '../components/CaseSubNav';
import { StatusBadge } from '../components/StatusBadge';

export function CaseDocumentsPage() {
  const { caseId } = useParams();
  const { fail } = useOutletContext();
  const ne = useI18n().lang === 'ne';
  const [ready, setReady] = useState(false);
  const [docs, setDocs] = useState([]);
  const [docType, setDocType] = useState('offer_letter');
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [summaryModal, setSummaryModal] = useState(null);
  const [summarizingId, setSummarizingId] = useState(null);

  const request = useRef(null);
  const loadDocs = async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const res = await apiRequest(`/cases/${caseId}/documents`, { signal: controller.signal });
      if (controller.signal.aborted) return;
      setDocs(res);
      setReady(true);
    } catch (err) { if (!controller.signal.aborted) fail(err); }
  };

  useEffect(() => {
    setReady(false);
    setDocs([]);
    loadDocs();
    return () => request.current?.abort();
  }, [caseId]);

  // Poll automatically while any document is queued or processing
  useEffect(() => {
    const hasPending = docs.some((d) => ['uploaded', 'queued', 'processing'].includes(d.processing_status));
    if (!hasPending) return undefined;
    const timer = setInterval(loadDocs, 2000);
    return () => clearInterval(timer);
  }, [docs]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) return;
    setError('');
    const form = e.currentTarget;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('document_type', docType);
      formData.append('file', file);
      await apiRequest(`/cases/${caseId}/documents`, {
        method: 'POST',
        body: formData,
      });
      form.querySelector('input[type=file]').value = '';
      setFile(null);
      await loadDocs();
    } catch (err) {
      setError(ne ? (err.status === 413 ? 'फाइल धेरै ठूलो छ।' : err.status === 409 ? 'विवरण फेरिएको छ। फेरि जाँच्नुहोस्।' : 'विवरण र फाइलको ढाँचा जाँचेर पुनः प्रयास गर्नुहोस्।') : err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (docId) => {
    if (!window.confirm(ne ? 'कागजात र यसका विवरण हटाउनुहुन्छ?' : 'Delete this uploaded document and its extracted fields?')) return;
    await apiRequest(`/documents/${docId}`, { method: 'DELETE' });
    loadDocs();
  };

  const handleSummarize = async (doc) => {
    setSummarizingId(doc.id);
    try {
      const res = await apiRequest(`/documents/${doc.id}/summarize`, { method: 'POST' });
      setSummaryModal({ filename: doc.original_filename, ...res });
    } catch (err) {
      setSummaryModal({ filename: doc.original_filename, summary: ne ? 'सारांश तयार भएन। फेरि प्रयास गर्नुहोस्।' : err.message });
    } finally {
      setSummarizingId(null);
    }
  };

  const hasOffer = docs.some(d => d.document_type === 'offer_letter');
  const hasContract = docs.some(d => d.document_type === 'contract');
  if (!ready) return <div role="status">…</div>;
  return (
    <div className="space-y-6 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-[#10263A]">{ne ? 'केसका कागजात' : 'Case Documents'}</h1>
        <Link
          to={`/cases/${caseId}/extraction`}
          className="px-4 py-2 rounded-xl bg-[#EAF7F4] text-[#086467] text-sm font-semibold hover:bg-[#087F83] hover:text-white transition-colors"
        >
          {ne ? 'निकालिएका विवरण जाँच्नुहोस् →' : 'Proceed to Extraction Review →'}
        </Link>
      </div>

      <CaseSubNav caseId={caseId} />
      <p className="text-sm text-slate-600">{ne ? 'एउटा कामका कागजात र नतिजा एउटै निजी केसमा रहन्छन्। दोस्रो कागजात पछि पनि थप्न सकिन्छ। लट मात्र छ भने ' : 'A private case keeps documents and results for one job together. You can add the other document later. With just a lot number, use '}
        <Link className="font-semibold text-teal" to={`/cases/${caseId}/references`}>{ne ? 'लट जाँच' : 'case lookup'}</Link>
        {ne ? ' वा कागजात नचाहिने ' : ' or browse '}
        <Link className="font-semibold text-teal" to="/references">{ne ? 'सार्वजनिक अन्तर्वार्ता खोज' : 'public interviews without uploading'}</Link>.
      </p>

      <form onSubmit={handleUpload} className="bg-white rounded-2xl border border-[#E1E8ED] p-6 space-y-4 shadow-sm">
        <h2 className="text-lg font-bold text-[#10263A]">{ne ? 'रोजगारीको कागजात अपलोड गर्नुहोस्' : 'Upload Employment Document'}</h2>
        <p className="text-sm text-slate-600">{ne ? 'अफर पत्र, करारपत्र वा दुवै अपलोड गर्नुहोस्। द्रव्यले सर्तहरू निकाल्छ र लट नम्बर भेटिएमा DOFE अभिलेख खोज्छ।' : 'Upload an offer letter, an employment contract, or both. Dravya extracts employment terms and searches stored DOFE records when it detects a lot number.'}</p>
        <p className="text-xs text-[#64748B]">
          {ne ? 'PDF, PNG, JPG वा WEBP (बढीमा १५ MB)। फाइल निजी रूपमा राखिन्छ।' : 'Accepted formats: PDF, PNG, JPG, WEBP (max 15 MB). Files are stored privately outside the public web root.'}
        </p>
        {hasOffer !== hasContract && (
          <button type="button" disabled={uploading} className="text-sm font-semibold text-teal underline"
            onClick={() => setDocType(hasOffer ? 'contract' : 'offer_letter')}>
            {hasOffer
              ? (ne ? 'तुलनाका लागि करारपत्र थप्नुहोस्' : 'Add the contract for comparison')
              : (ne ? 'तुलनाका लागि अफर पत्र थप्नुहोस्' : 'Add the offer letter for comparison')}
          </button>
        )}
        {error && <div role="alert" className="p-3 rounded-lg bg-[#FEF2F2] text-[#C44848] text-sm">{error}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end [&>div]:min-w-0">
          <div>
            <label className="block text-sm font-medium text-[#10263A] mb-1">{ne ? 'कागजातको प्रकार' : 'Document Type'}</label>
            <select
              aria-label={ne ? 'कागजातको प्रकार' : 'Document Type'}
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] bg-white text-sm"
            >
              <option value="offer_letter">{ne ? 'अफर पत्र' : 'Offer Letter'}</option>
              <option value="contract">{ne ? 'रोजगार करारपत्र' : 'Employment Contract'}</option>
              <option value="other">{ne ? 'अन्य सहायक कागजात' : 'Other Supporting Document'}</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-[#10263A] mb-1">{ne ? 'फाइल छान्नुहोस्' : 'Select File'}</label>
            <input
              type="file"
              aria-label={ne ? 'फाइल छान्नुहोस्' : 'Select File'}
              accept=".pdf,.png,.jpg,.jpeg,.webp"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="w-full min-w-0 max-w-full text-sm text-[#64748B] file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-[#EAF7F4] file:text-[#086467] file:font-semibold"
            />
          </div>
          <button
            type="submit"
            disabled={!file || uploading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold disabled:opacity-50"
          >
            <UploadCloud className="w-4 h-4" />
            <span role="status">{uploading ? (ne ? 'अपलोड हुँदै छ…' : 'Uploading...') : (ne ? 'अपलोड गरेर पढ्नुहोस्' : 'Upload & Process')}</span>
          </button>
        </div>
      </form>
      <LotReview caseId={caseId} revision={docs.map(d => d.id + d.processing_status).join()} />

      <div className="bg-white rounded-2xl border border-[#E1E8ED] divide-y divide-[#E1E8ED] shadow-sm">
        {docs.length === 0 ? (
          <div className="p-8 text-center text-[#64748B]">
            {ne ? 'पहिलो कागजात थप्नुहोस्।' : 'Upload your first employment document above.'}
          </div>
        ) : (
          docs.map((d) => (
            <div key={d.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex min-w-0 items-start gap-3 [overflow-wrap:anywhere]">
                <div className="w-10 h-10 rounded-xl bg-[#EAF7F4] text-[#087F83] flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-semibold text-[#10263A]">{d.original_filename}</div>
                  <div className="text-xs text-[#64748B] mt-0.5">
                    {ne ? ({contract:'करारपत्र',offer_letter:'अफर पत्र',other:'सहायक कागजात'})[d.document_type] : d.document_type.replace('_', ' ').toUpperCase()} • {(d.file_size / 1024).toFixed(1)} KB • {ne ? 'प्रविधि' : 'Engine:'}{' '}
                    {d.ocr_engine || (ne ? 'पर्खिँदै' : 'pending')}
                  </div>
                  {d.extraction_error && (
                    <div className="text-xs text-[#B76A18] mt-1">{ne && d.extraction_error.includes('nep.traineddata') ? 'नेपाली अक्षर पढ्न nep.traineddata चाहिन्छ।' : ne ? 'फाइल जाँच्नुहोस् वा स्पष्ट प्रति फेरि थप्नुहोस्।' : d.extraction_error}</div>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={d.processing_status} />
                <a
                  href={buildAuthorizedFileUrl(`/documents/${d.id}/download?inline=true`)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E1E8ED] text-xs font-semibold text-[#10263A] hover:bg-[#F7F9FB]"
                >
                  <Eye className="w-3.5 h-3.5" /> {ne ? 'हेर्नुहोस्' : 'Preview'}
                </a>
                <a
                  href={buildAuthorizedFileUrl(`/documents/${d.id}/download`)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E1E8ED] text-xs font-semibold text-[#10263A] hover:bg-[#F7F9FB]"
                >
                  <Download className="w-3.5 h-3.5" /> {ne ? 'डाउनलोड' : 'Download'}
                </a>
                <button
                  type="button"
                  onClick={() => handleSummarize(d)}
                  disabled={summarizingId === d.id}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#EAF7F4] text-xs font-semibold text-[#086467] hover:bg-[#087F83] hover:text-white"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>{summarizingId === d.id ? (ne ? 'सारांश बन्दै छ…' : 'Summarizing...') : (ne ? 'एआई सारांश' : 'AI Summary')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(d.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#C44848] hover:bg-[#FEF2F2]"
                  aria-label="Delete document"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {summaryModal && (
        <div className="bg-white rounded-2xl border-2 border-[#087F83] p-6 shadow-md space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-[#10263A] flex items-center gap-2">
              <Bot className="w-5 h-5 text-[#087F83]" />
              <span>{ne ? 'कागजातको व्याख्या' : 'Document Explanation:'} {summaryModal.filename}</span>
            </h3>
            <button
              type="button"
              onClick={() => setSummaryModal(null)}
              className="text-xs font-semibold text-[#64748B] hover:text-[#10263A]"
            >
              {ne ? 'बन्द गर्नुहोस्' : 'Close'}
            </button>
          </div>
          <div className="text-sm text-[#182532] whitespace-pre-wrap leading-relaxed">{summaryModal.summary}</div>
        </div>
      )}
    </div>
  );
}
