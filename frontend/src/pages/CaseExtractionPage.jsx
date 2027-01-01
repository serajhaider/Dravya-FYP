import { LotReview } from '../components/LotReview';
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, Edit3, Save } from 'lucide-react';
import { apiRequest } from '../api/client';
import { CaseSubNav } from '../components/CaseSubNav';
import { StatusBadge } from '../components/StatusBadge';
import { useI18n } from '../context/I18nContext';

export function CaseExtractionPage() {
  const { caseId } = useParams();
  const { t, lang } = useI18n();
  const ne = lang === "ne";
  const [docs, setDocs] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [editValue, setEditValue] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest(`/cases/${caseId}/extraction`);
      setDocs(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [caseId]);

  const handleConfirm = async (cond) => {
    await apiRequest(`/extraction-conditions/${cond.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        user_reviewed_value: cond.user_reviewed_value ?? cond.extracted_value ?? '',
        review_status: 'confirmed',
      }),
    });
    load();
  };

  const handleSaveEdit = async (cond) => {
    await apiRequest(`/extraction-conditions/${cond.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        user_reviewed_value: editValue,
        review_status: 'edited',
      }),
    });
    setEditingId(null);
    load();
  };

  return (
    <div className="space-y-6 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#10263A]">{ne ? 'निकालिएका विवरणको समीक्षा' : 'Extraction Review'}</h1>
          <p className="text-sm text-[#64748B]">
            {ne ? 'तुलना गर्नुअघि विवरण जाँच्नुहोस् र सच्याउनुहोस्। मूल पाठ सुरक्षित रहन्छ।' : 'Verify or correct extracted fields before comparing. Original extracted values are always preserved.'}
          </p>
        </div>
        <Link
          to={`/cases/${caseId}/comparison`}
          className="px-4 py-2 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold"
        >
          {ne ? 'तुलना हेर्नुहोस् →' : 'View Comparison →'}
        </Link>
      </div>

      <CaseSubNav caseId={caseId} />
      {!loading && <LotReview caseId={caseId} />}

      {loading ? (
        <div className="text-[#64748B]">{ne ? 'विवरण लोड हुँदै छ…' : 'Loading extracted fields...'}</div>
      ) : docs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E1E8ED] p-8 text-center text-[#64748B]">
          {ne ? 'पहिले कागजात अपलोड गर्नुहोस्।' : 'No documents uploaded yet. Upload your documents first.'}
        </div>
      ) : (
        <div className="space-y-6 [overflow-wrap:anywhere]">
          {docs.map((doc) => (
            <div key={doc.document_id} className="bg-white rounded-2xl border border-[#E1E8ED] p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E1E8ED] pb-3">
                <div>
                  <span className="text-xs font-bold uppercase text-[#087F83]">
                    {ne ? ({contract:'करारपत्र',offer_letter:'अफर पत्र',other:'सहायक कागजात'})[doc.document_type] : doc.document_type.replace('_',' ')}
                  </span>
                  <h2 className="text-lg font-bold text-[#10263A]">{doc.original_filename}</h2>
                </div>
                <StatusBadge status={doc.processing_status} />
              </div>

              {doc.extraction_error && (
                <div className="p-3 rounded-xl bg-[#FFF7ED] border border-[#B76A18]/25 text-xs text-[#B76A18]">
                  {ne ? (doc.extraction_error.includes('nep.traineddata') ? 'नेपाली अक्षर पढ्न nep.traineddata चाहिन्छ।' : doc.extraction_error.includes('could not be decoded') ? 'पीडीएफका केही अक्षर पढ्न सकिएन। मूल कागजात हेरेर छुटेका विवरण सच्याउनुहोस्।' : 'फाइलका विवरण जाँच्नुहोस्। आवश्यक भए स्पष्ट प्रति पुनः अपलोड गर्नुहोस्।') : doc.extraction_error}
                </div>
              )}

              <div className="divide-y divide-[#E1E8ED]">
                {doc.conditions.map((cond) => {
                  const activeVal = cond.user_reviewed_value ?? cond.extracted_value;
                  const isEditing = editingId === cond.id;
                  return (
                    <div key={cond.id} className="py-3.5 grid sm:grid-cols-12 gap-3 items-center">
                      <div className="sm:col-span-3">
                        <div className="text-sm font-semibold text-[#10263A]">
                          {t.fields[cond.field_name] || cond.field_name}
                        </div>
                        {cond.source_location && (
                          <div className="text-[11px] text-[#64748B] mt-0.5">{ne ? cond.source_location.replace(/^Page (\d+):/, 'पृष्ठ $1 ·').replace(/^Detected currency token/, 'मुद्रा').replace(/^Detected payment period/, 'भुक्तानी अवधि') : cond.source_location}</div>
                        )}
                      </div>

                      <div className="sm:col-span-5">
                        {isEditing ? (
                          <input
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg border border-[#087F83] text-sm"
                            placeholder={ne ? 'सही विवरण लेख्नुहोस्' : 'Enter corrected value...'}
                          />
                        ) : (
                          <div>
                            <div className="text-sm text-[#182532] font-medium">
                              {activeVal || <span className="text-[#64748B] italic">{ne ? 'भेटिएन' : 'Not detected'}</span>}
                            </div>
                            {cond.user_reviewed_value != null && cond.extracted_value && cond.user_reviewed_value !== cond.extracted_value && (
                              <div className="text-[11px] text-[#64748B]">
                                {ne ? 'मूल पाठ' : 'Original extracted:'} {cond.extracted_value}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="sm:col-span-2">
                        <StatusBadge status={cond.review_status} label={cond.review_status === 'pending' ? (ne ? 'समीक्षा बाँकी' : 'Pending review') : undefined} />
                        {cond.confidence && (
                          <div className="text-[11px] text-[#64748B] mt-0.5">
                            {ne ? 'स्वचालित रूपमा निकालिएको' : 'Automatically extracted'}
                          </div>
                        )}
                      </div>

                      <div className="sm:col-span-2 flex justify-end gap-2">
                        {isEditing ? (
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(cond)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#087F83] text-white text-xs font-semibold"
                          >
                            <Save className="w-3.5 h-3.5" /> {ne ? 'राख्नुहोस्' : 'Save'}
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(cond.id);
                                setEditValue(activeVal || '');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E1E8ED] text-xs font-semibold text-[#10263A]"
                            >
                              <Edit3 className="w-3.5 h-3.5" /> {ne ? 'सच्याउनुहोस्' : 'Edit'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleConfirm(cond)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EAF7F4] text-xs font-semibold text-[#23836B]"
                            >
                              <Check className="w-3.5 h-3.5" /> {ne ? 'पुष्टि गर्नुहोस्' : 'Confirm'}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
