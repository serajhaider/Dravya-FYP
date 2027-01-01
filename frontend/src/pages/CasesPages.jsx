import { SourceNote } from '../components/LotReview';
import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router-dom';
import { Archive, FileText, PlusCircle, RotateCcw, Save, Search } from 'lucide-react';
import { apiRequest, buildAuthorizedFileUrl } from '../api/client';
import { useDofeRefresh } from '../features/dofe/useDofeRefresh';
import { CaseSubNav } from '../components/CaseSubNav';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';

export function CasesListPage() {
  const { t } = useI18n();
  const [cases, setCases] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search.trim()) params.set('q', search.trim());
    if (statusFilter) params.set('status_filter', statusFilter);
    try {
      const res = await apiRequest(`/cases?${params.toString()}`);
      setCases(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-[#10263A]">{t.nav.myCases}</h1>
        <Link
          to="/cases/create"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold"
        >
          <PlusCircle className="w-4 h-4" />
          <span>{t.dashboard.newCase}</span>
        </Link>
      </div>

      <div className="bg-white rounded-2xl border border-[#E1E8ED] p-4 flex flex-wrap gap-3 items-center">
        <div className="flex-1 min-w-[200px] relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-3" />
          <input
            placeholder="Search by title, country, employer, or position..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E1E8ED] text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-[#E1E8ED] bg-white text-sm"
        >
          <option value="">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="in_review">In Review</option>
          <option value="completed">Completed</option>
          <option value="archived">Archived</option>
        </select>
        <button
          type="button"
          onClick={load}
          className="px-4 py-2 rounded-xl bg-[#10263A] text-white text-sm font-semibold"
        >
          Filter
        </button>
      </div>

      {loading ? (
        <div className="text-[#64748B]">Loading cases...</div>
      ) : cases.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E1E8ED] p-10 text-center text-[#64748B]">
          {t.dashboard.noCases}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {cases.map((c) => (
            <Link
              key={c.id}
              to={`/cases/${c.id}`}
              className="bg-white rounded-2xl border border-[#E1E8ED] p-5 shadow-sm hover:border-[#087F83] transition-colors flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <StatusBadge status={c.status} />
                  {c.dofe_lot_no && (
                    <span className="text-xs font-semibold text-[#087F83]">Lot #{c.dofe_lot_no}</span>
                  )}
                </div>
                <h2 className="font-bold text-[#10263A] text-lg">{c.title}</h2>
                <p className="text-sm text-[#64748B] mt-1">
                  {c.destination_country || 'Country N/A'} • {c.job_position || 'Role N/A'}
                </p>
                {c.employer_name && (
                  <p className="text-xs text-[#64748B] mt-1">Employer: {c.employer_name}</p>
                )}
              </div>
              <div className="pt-3 border-t border-[#E1E8ED] flex justify-between text-xs text-[#64748B]">
                <span>{c.document_count} documents</span>
                <span>{c.finding_count} findings</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function CreateCasePage() {
  const { lang } = useI18n();
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const lotNo = searchParams.get('lot_no') || '';
  const jobKey = searchParams.get('job_key') || '';
  const draftKey = `dravya_case_draft_${user?.id || 'guest'}`;
  const touchedKey = `${draftKey}_touched`;
  const [form, setForm] = useState({
    title: '',
    destination_country: '',
    job_position: '',
    employer_name: '',
    recruitment_agency: '',
    dofe_lot_no: '',
    notes: '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [selectedJob, setSelectedJob] = useState(null);
  const [revision, refreshRole] = useDofeRefresh(selectedJob?.deadline_at, Boolean(lotNo && jobKey));
  const unavailable = lang === 'ne' ? 'यो लट वा पदको आवेदन म्याद बाँकी रहेको पुष्टि भएन।' : 'This lot or role has no confirmed remaining application deadline.';
  const draftLoaded = useRef(false);
  const touchedFields = useRef(new Set());

  useEffect(() => {
    let active = true;
    refreshUser().catch(() => {
      if (active) setError(lang === 'ne' ? 'तपाईंको प्रोफाइल लोड हुन सकेन।' : 'Could not refresh your profile.');
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user || draftLoaded.current) return;
    const saved = sessionStorage.getItem(draftKey);
    if (saved) {
      try {
        setForm((current) => ({ ...current, ...JSON.parse(saved) }));
        const savedTouched = JSON.parse(sessionStorage.getItem(touchedKey) || '[]');
        if (Array.isArray(savedTouched)) touchedFields.current = new Set(savedTouched);
      } catch {
        sessionStorage.removeItem(draftKey);
        sessionStorage.removeItem(touchedKey);
      }
    }
    draftLoaded.current = true;
  }, [user, draftKey]);

  useEffect(() => {
    if (draftLoaded.current) sessionStorage.setItem(draftKey, JSON.stringify(form));
  }, [form, draftKey]);

  useEffect(() => {
    setSelectedJob(null);
    if (!lotNo || !jobKey || !draftLoaded.current) return;
    let active = true;
    apiRequest(`/references/${encodeURIComponent(lotNo)}`)
      .then((detail) => {
        const job = detail.jobs?.find((item) => item.job_key === jobKey);
        if (!job) throw new Error(lang === 'ne' ? 'छानिएको पद अब उपलब्ध छैन।' : 'The selected DOFE role is no longer available.');
        if (!active) return;
        setError('');
        setSelectedJob(job);
        const defaults = {
          destination_country: job.country_name || detail.country_name || '',
          job_position: job.skill_name || '',
          employer_name: job.company_name || detail.company_name || '',
          recruitment_agency: job.recruitment_agency || detail.recruitment_agency || '',
          dofe_lot_no: detail.lot_no || lotNo,
          title: `${job.skill_name || 'Employment'} - ${job.country_name || detail.country_name || 'Offer'}`,
        };
        setForm((current) => {
          const next = { ...current, dofe_lot_no: detail.lot_no };
          Object.entries(defaults).forEach(([field, value]) => {
            if (!touchedFields.current.has(field) && !current[field]) next[field] = value;
          });
          return next;
        });
      })
      .catch((err) => {
        if (active) setError(err.status === 404 ? unavailable : (lang === 'ne' ? 'पद जाँच्न सकिएन। फेरि प्रयास गर्नुहोस्।' : err.message));
      });
    return () => {
      active = false;
    };
  }, [lotNo, jobKey, lang, draftKey, revision]);

  const updateField = (field, value) => {
    touchedFields.current.add(field);
    sessionStorage.setItem(touchedKey, JSON.stringify([...touchedFields.current]));
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      // The API validates and saves this exact role and the case in one transaction.
      const { id: caseId } = await apiRequest('/cases', {
        method: 'POST',
        body: JSON.stringify(jobKey ? { ...form, dofe_lot_no: lotNo, job_key: jobKey } : form),
      });
      sessionStorage.removeItem(draftKey);
      sessionStorage.removeItem(touchedKey);
      navigate(`/cases/${caseId}/documents`);
    } catch (err) {
      setError(err.status === 409 ? unavailable : (lang === 'ne' ? 'केस सुरक्षित गर्न सकिएन। फेरि प्रयास गर्नुहोस्।' : err.message));
      if (err.status === 409 && jobKey) refreshRole();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#10263A]">
          {lang === 'ne' ? 'नयाँ प्रमाणीकरण केस बनाउनुहोस्' : 'Create New Verification Case'}
        </h1>
        <p className="text-sm text-[#64748B] mt-1">
          {lang === 'ne'
            ? 'DOFE लट नम्बर नभए पनि केस बनाउन सक्नुहुन्छ। केस सुरक्षित गरेपछि आफ्ना कागजात अपलोड गर्नुहोस्।'
            : 'You can create a case even if you do not have a DOFE lot number yet. After saving, you will upload your documents.'}
        </p>
      </div>

      {user && (
        <section className="rounded-2xl border border-[#E1E8ED] bg-white p-4 shadow-sm" aria-label={lang === 'ne' ? 'तपाईंको प्रोफाइल विवरण' : 'Your profile details'}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#10263A]">{lang === 'ne' ? 'तपाईंको विवरण' : 'Your details'}</h2>
              <p className="mt-1 text-xs text-[#64748B]">
                {[user.full_name, user.email, user.phone_number, user.district].filter(Boolean).join(' · ') || (lang === 'ne' ? 'प्रोफाइल विवरण उपलब्ध छैन।' : 'No profile details available.')}
              </p>
            </div>
            <Link to="/settings" className="text-xs font-semibold text-[#087F83] hover:underline">
              {lang === 'ne' ? 'प्रोफाइल सम्पादन' : 'Edit profile'}
            </Link>
          </div>
        </section>
      )}

      {selectedJob && (
        <div className="rounded-xl border border-[#0D7A7A]/25 bg-[#EAF7F4] p-3 text-sm text-[#0B5255]">
          {lang === 'ne' ? 'छानिएको DOFE पद:' : 'Selected DOFE role:'} <strong>{selectedJob.skill_name}</strong> · {selectedJob.company_name || selectedJob.country_name}
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-[#E1E8ED] p-6 space-y-4 shadow-sm">
        {error && <div className="p-3 rounded-lg bg-[#FEF2F2] text-[#C44848] text-sm">{error}</div>}
        <div>
          <label className="block text-sm font-medium text-[#10263A] mb-1">{lang === 'ne' ? 'केसको नाम *' : 'Case Name *'}</label>
          <input
            required
            placeholder={lang === 'ne' ? 'उदाहरण: दुबईको गोदाम सहायकको प्रस्ताव' : 'e.g. Dubai Warehouse Helper Offer - Dec 2026'}
            value={form.title}
            onChange={(e) => updateField('title', e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED]"
          />
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-[#10263A] mb-1">{lang === 'ne' ? 'गन्तव्य देश' : 'Destination Country'}</label>
            <input
              placeholder={lang === 'ne' ? 'उदाहरण: युएई, कतार, मलेसिया' : 'e.g. UAE, Qatar, Malaysia'}
              value={form.destination_country}
              onChange={(e) => updateField('destination_country', e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#10263A] mb-1">{lang === 'ne' ? 'कामको पद' : 'Job Position'}</label>
            <input
              placeholder={lang === 'ne' ? 'उदाहरण: सामान्य सहायक' : 'e.g. General Helper'}
              value={form.job_position}
              onChange={(e) => updateField('job_position', e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED]"
            />
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-[#10263A] mb-1">{lang === 'ne' ? 'रोजगारदाता / कम्पनी' : 'Employer / Company'}</label>
            <input
              value={form.employer_name}
              onChange={(e) => updateField('employer_name', e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#10263A] mb-1">{lang === 'ne' ? 'भर्ना एजेन्सी' : 'Recruitment Agency'}</label>
            <input
              value={form.recruitment_agency}
              onChange={(e) => updateField('recruitment_agency', e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED]"
            />
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-[#10263A] mb-1">{lang === 'ne' ? 'DOFE लट नम्बर (ऐच्छिक)' : 'DOFE Lot Number (Optional)'}</label>
          <input
            placeholder="e.g. 245891"
            readOnly={Boolean(jobKey)}
            value={form.dofe_lot_no}
            onChange={(e) => updateField('dofe_lot_no', e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED]"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-[#10263A] mb-1">{lang === 'ne' ? 'थप टिप्पणी' : 'Additional Notes'}</label>
          <textarea
            rows={3}
            value={form.notes}
            onChange={(e) => updateField('notes', e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED]"
          />
        </div>
        <button
          type="submit"
          disabled={saving || Boolean(jobKey && !selectedJob)}
          className="px-6 py-3 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white font-semibold disabled:opacity-60"
        >
          {saving
            ? lang === 'ne' ? 'बनाउँदैछ...' : 'Creating...'
            : lang === 'ne' ? 'केस बनाउनुहोस् र कागजात अपलोड गर्नुहोस्' : 'Create Case & Upload Documents'}
        </button>
        {jobKey && (
          <button
            type="button"
            onClick={() => {
              updateField('dofe_lot_no', '');
              setError('');
              navigate('/cases/create', { replace: true });
            }}
            className="ml-3 text-sm font-semibold text-[#64748B] underline"
          >
            {lang === 'ne' ? 'DOFE लट नजोडी अघि बढ्नुहोस्' : 'Continue without linking the DOFE lot'}
          </button>
        )}
      </form>
    </div>
  );
}

export function CaseOverviewPage() {
  const { lang } = useI18n();
  const { caseId } = useParams();
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [msg, setMsg] = useState('');

  const { caseData, fail } = useOutletContext();
  const load = async (snapshot) => {
    const res = snapshot || await apiRequest(`/cases/${caseId}`);
    setData(res);
    setForm({
      title: res.title || '',
      destination_country: res.destination_country || '',
      job_position: res.job_position || '',
      employer_name: res.employer_name || '',
      recruitment_agency: res.recruitment_agency || '',
      dofe_lot_no: res.dofe_lot_no || '',
      status: res.status || 'draft',
      notes: res.notes || '',
    });
  };

  useEffect(() => {
    load(caseData);
  }, [caseData]);

  const handleSave = async (e) => {
    e.preventDefault();
    setMsg('');
    try {
      await apiRequest(`/cases/${caseId}`, { method: 'PATCH', body: JSON.stringify(form) });
      setMsg(lang === 'ne' ? 'केसको विवरण अद्यावधिक भयो।' : 'Case details updated.');
      load().catch(fail);
    } catch (err) {
      setMsg(lang === 'ne' ? 'केस अद्यावधिक भएन। लट र पदको म्याद जाँच्नुहोस्।' : err.message);
    }
  };

  const handleArchiveToggle = async () => {
    const endpoint = data.status === 'archived' ? 'reopen' : 'archive';
    await apiRequest(`/cases/${caseId}/${endpoint}`, { method: 'POST' });
    load().catch(fail);
  };

  if (!data || !form) return <div className="text-[#64748B]">Loading case...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-[#10263A]">{data.title}</h1>
            <StatusBadge status={data.status} />
          </div>
          <p className="text-sm text-[#64748B] mt-1">
            {data.counts.documents} docs • {data.counts.findings} findings • Checklist {data.counts.checklist_checked}/{data.counts.checklist_total}
          </p>
        </div>
        <button
          type="button"
          onClick={handleArchiveToggle}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#E1E8ED] bg-white text-sm font-semibold text-[#10263A] hover:bg-[#F7F9FB]"
        >
          {data.status === 'archived' ? <RotateCcw className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
          <span>{data.status === 'archived' ? 'Reopen Case' : 'Archive Case'}</span>
        </button>
      </div>

      <CaseSubNav caseId={caseId} />
      <SourceNote data={data.comparison_state} />

      <div className="grid lg:grid-cols-12 gap-6">
        <form onSubmit={handleSave} className="lg:col-span-7 bg-white rounded-2xl border border-[#E1E8ED] p-6 space-y-4 shadow-sm">
          <h2 className="text-lg font-bold text-[#10263A]">Case Details</h2>
          {msg && <div className="p-3 rounded-lg bg-[#EAF7F4] text-[#086467] text-sm">{msg}</div>}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#64748B] mb-1">Case Title</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-[#E1E8ED] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Destination Country</label>
              <input
                value={form.destination_country}
                onChange={(e) => setForm({ ...form, destination_country: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-[#E1E8ED] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Job Position</label>
              <input
                value={form.job_position}
                onChange={(e) => setForm({ ...form, job_position: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-[#E1E8ED] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Employer</label>
              <input
                value={form.employer_name}
                onChange={(e) => setForm({ ...form, employer_name: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-[#E1E8ED] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Recruitment Agency</label>
              <input
                value={form.recruitment_agency}
                onChange={(e) => setForm({ ...form, recruitment_agency: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-[#E1E8ED] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">DOFE Lot No</label>
              <input
                readOnly={Boolean(data.selected_reference_snapshot)}
                value={form.dofe_lot_no}
                onChange={(e) => setForm({ ...form, dofe_lot_no: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-[#E1E8ED] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-[#E1E8ED] bg-white text-sm"
              >
                <option value="draft">Draft</option>
                <option value="in_review">In Review</option>
                <option value="completed">Completed</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#64748B] mb-1">Notes</label>
              <textarea
                rows={3}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-[#E1E8ED] text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold"
          >
            <Save className="w-4 h-4" />
            <span>Save Changes</span>
          </button>
        </form>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E1E8ED] p-6 space-y-4 shadow-sm">
          <h2 className="text-lg font-bold text-[#10263A]">Case Activity</h2>
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {data.activities.map((a) => (
              <div key={a.id} className="p-3 rounded-xl bg-[#F7F9FB] border border-[#E1E8ED] text-sm">
                <div className="text-[#10263A] font-medium">{a.description}</div>
                <div className="text-xs text-[#64748B] mt-1">{new Date(a.created_at).toLocaleString()}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function MyDocumentsPage() {
  const [docs, setDocs] = useState([]);
  useEffect(() => {
    apiRequest('/documents').then(setDocs);
  }, []);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#10263A]">My Documents</h1>
      {docs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E1E8ED] p-8 text-[#64748B]">
          No documents uploaded yet. Open a verification case to upload an offer letter, contract or both.
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E1E8ED] divide-y divide-[#E1E8ED]">
          {docs.map((d) => (
            <div key={d.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <FileText className="w-5 h-5 text-[#087F83]" />
                <div>
                  <div className="font-semibold text-[#10263A]">{d.original_filename}</div>
                  <div className="text-xs text-[#64748B]">
                    {d.document_type.replace('_', ' ')} • Case #{d.case_id}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <StatusBadge status={d.processing_status} />
                <a
                  href={buildAuthorizedFileUrl(`/documents/${d.id}/download`)}
                  className="text-xs font-semibold text-[#087F83] hover:underline"
                >
                  Download
                </a>
                <Link
                  to={`/cases/${d.case_id}/documents`}
                  className="text-xs font-semibold text-[#10263A] hover:underline"
                >
                  Open Case
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function CaseQuickPickerPage({ title, section }) {
  const [cases, setCases] = useState([]);
  useEffect(() => {
    apiRequest('/cases').then(setCases);
  }, []);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#10263A]">{title}</h1>
      <p className="text-sm text-[#64748B]">Select a verification case to open its {title.toLowerCase()}:</p>
      {cases.length === 0 ? (
        <Link to="/cases/create" className="inline-flex px-4 py-2 rounded-xl bg-[#087F83] text-white font-semibold text-sm">
          Create Your First Case
        </Link>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {cases.map((c) => (
            <Link
              key={c.id}
              to={`/cases/${c.id}/${section}`}
              className="bg-white rounded-2xl border border-[#E1E8ED] p-5 hover:border-[#087F83] shadow-sm"
            >
              <div className="font-bold text-[#10263A]">{c.title}</div>
              <div className="text-xs text-[#64748B] mt-1">
                {c.destination_country || 'Country N/A'} • {c.job_position || 'Role N/A'}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
