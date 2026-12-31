import React, { useEffect, useState } from 'react';
import { Link, useOutletContext, useParams } from 'react-router-dom';
import { Bot, Download, Eye, FileText, Trash2, UploadCloud } from 'lucide-react';
import { apiRequest, buildAuthorizedFileUrl } from '../api/client';
import { CaseSubNav } from '../components/CaseSubNav';
import { StatusBadge } from '../components/StatusBadge';

export function CaseDocumentsPage() {
  const { caseId } = useParams();
  const { fail } = useOutletContext();
  const [ready, setReady] = useState(false);
  const [docs, setDocs] = useState([]);
  const [docType, setDocType] = useState('offer_letter');
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [summaryModal, setSummaryModal] = useState(null);
  const [summarizingId, setSummarizingId] = useState(null);

  const loadDocs = async () => {
    try {
      const res = await apiRequest(`/cases/${caseId}/documents`);
      setDocs(res);
      setReady(true);
    } catch (err) { fail(err); }
  };

  useEffect(() => {
    loadDocs();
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
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('document_type', docType);
      formData.append('file', file);
      await apiRequest(`/cases/${caseId}/documents`, {
        method: 'POST',
        body: formData,
      });
      setFile(null);
      await loadDocs();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (docId) => {
    if (!window.confirm('Delete this uploaded document and its extracted fields?')) return;
    await apiRequest(`/documents/${docId}`, { method: 'DELETE' });
    loadDocs();
  };

  const handleSummarize = async (doc) => {
    setSummarizingId(doc.id);
    try {
      const res = await apiRequest(`/documents/${doc.id}/summarize`, { method: 'POST' });
      setSummaryModal({ filename: doc.original_filename, ...res });
    } catch (err) {
      setSummaryModal({ filename: doc.original_filename, summary: err.message });
    } finally {
      setSummarizingId(null);
    }
  };

  if (!ready) return <div role="status">…</div>;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-[#10263A]">Case Documents</h1>
        <Link
          to={`/cases/${caseId}/extraction`}
          className="px-4 py-2 rounded-xl bg-[#EAF7F4] text-[#086467] text-sm font-semibold hover:bg-[#087F83] hover:text-white transition-colors"
        >
          Proceed to Extraction Review →
        </Link>
      </div>

      <CaseSubNav caseId={caseId} />

      <form onSubmit={handleUpload} className="bg-white rounded-2xl border border-[#E1E8ED] p-6 space-y-4 shadow-sm">
        <h2 className="text-lg font-bold text-[#10263A]">Upload Employment Document</h2>
        <p className="text-xs text-[#64748B]">
          Accepted formats: PDF, PNG, JPG, WEBP (max 15 MB). Files are stored privately outside the public web root.
        </p>
        {error && <div className="p-3 rounded-lg bg-[#FEF2F2] text-[#C44848] text-sm">{error}</div>}
        <div className="grid sm:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-sm font-medium text-[#10263A] mb-1">Document Type</label>
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] bg-white text-sm"
            >
              <option value="offer_letter">Offer Letter</option>
              <option value="contract">Employment Contract</option>
              <option value="other">Other Supporting Document</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-[#10263A] mb-1">Select File</label>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="w-full text-sm text-[#64748B] file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-[#EAF7F4] file:text-[#086467] file:font-semibold"
            />
          </div>
          <button
            type="submit"
            disabled={!file || uploading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold disabled:opacity-50"
          >
            <UploadCloud className="w-4 h-4" />
            <span>{uploading ? 'Uploading...' : 'Upload & Process'}</span>
          </button>
        </div>
      </form>

      <div className="bg-white rounded-2xl border border-[#E1E8ED] divide-y divide-[#E1E8ED] shadow-sm">
        {docs.length === 0 ? (
          <div className="p-8 text-center text-[#64748B]">
            No documents uploaded for this case yet. Upload your Offer Letter and Employment Contract above.
          </div>
        ) : (
          docs.map((d) => (
            <div key={d.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#EAF7F4] text-[#087F83] flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-semibold text-[#10263A]">{d.original_filename}</div>
                  <div className="text-xs text-[#64748B] mt-0.5">
                    {d.document_type.replace('_', ' ').toUpperCase()} • {(d.file_size / 1024).toFixed(1)} KB • Engine:{' '}
                    {d.ocr_engine || 'pending'}
                  </div>
                  {d.extraction_error && (
                    <div className="text-xs text-[#B76A18] mt-1">{d.extraction_error}</div>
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
                  <Eye className="w-3.5 h-3.5" /> Preview
                </a>
                <a
                  href={buildAuthorizedFileUrl(`/documents/${d.id}/download`)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E1E8ED] text-xs font-semibold text-[#10263A] hover:bg-[#F7F9FB]"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </a>
                <button
                  type="button"
                  onClick={() => handleSummarize(d)}
                  disabled={summarizingId === d.id}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#EAF7F4] text-xs font-semibold text-[#086467] hover:bg-[#087F83] hover:text-white"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>{summarizingId === d.id ? 'Summarizing...' : 'AI Summary'}</span>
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
              <span>Document Explanation: {summaryModal.filename}</span>
            </h3>
            <button
              type="button"
              onClick={() => setSummaryModal(null)}
              className="text-xs font-semibold text-[#64748B] hover:text-[#10263A]"
            >
              Close
            </button>
          </div>
          <div className="text-sm text-[#182532] whitespace-pre-wrap leading-relaxed">{summaryModal.summary}</div>
        </div>
      )}
    </div>
  );
}
