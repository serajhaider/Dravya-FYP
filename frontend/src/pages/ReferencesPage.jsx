import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Briefcase, Clock, ExternalLink, Search } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { normalizeNepaliDigits } from '../features/home/numberUtils';

export function ReferencesPage() {
  const { lang } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState({
    lot_no: searchParams.get('lot_no') || '',
    country: searchParams.get('country') || '',
    company: searchParams.get('company') || '',
    skill: searchParams.get('skill') || '',
    agency: searchParams.get('agency') || '',
    currency: searchParams.get('currency') || '',
  });
  const page = Math.max(1, Number(searchParams.get('page') || 1));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const reqSeq = useRef(0);

  const loadRefs = async (activeFilters, targetPage, signal) => {
    const seq = ++reqSeq.current;
    setLoading(true);
    const params = new URLSearchParams({ page: String(targetPage), page_size: '12' });
    Object.entries(activeFilters).forEach(([k, v]) => {
      const cleaned = k === 'lot_no' ? normalizeNepaliDigits(v).trim() : (v || '').trim();
      if (cleaned) params.set(k, cleaned);
    });
    try {
      const res = await apiRequest(`/references?${params.toString()}`, { signal });
      if (seq === reqSeq.current) setData(res);
    } catch (err) {
      if (err.name !== 'AbortError' && seq === reqSeq.current) {
        setData({ db_available: false, notice: err.message, items: [], total: 0 });
      }
    } finally {
      if (seq === reqSeq.current) setLoading(false);
    }
  };

  useEffect(() => {
    const nextFilters = {
      lot_no: searchParams.get('lot_no') || '',
      country: searchParams.get('country') || '',
      company: searchParams.get('company') || '',
      skill: searchParams.get('skill') || '',
      agency: searchParams.get('agency') || '',
      currency: searchParams.get('currency') || '',
    };
    setFilters(nextFilters);
    const controller = new AbortController();
    loadRefs(nextFilters, page, controller.signal);
    return () => controller.abort();
  }, [searchParams]);

  const setPage = (nextPage) => {
    const next = new URLSearchParams(searchParams);
    next.set('page', String(nextPage));
    setSearchParams(next);
  };

  const handleSearch = (e) => {
    e.preventDefault();
    const next = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      const cleaned = k === 'lot_no' ? normalizeNepaliDigits(v).trim() : (v || '').trim();
      if (cleaned) next.set(k, cleaned);
    });
    next.set('page', '1');
    setSearchParams(next);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#10263A]">
          {lang === 'ne' ? 'DOFE सन्दर्भ खोज' : 'DOFE Reference Search'}
        </h1>
        <p className="text-sm text-[#64748B] mt-1">
          {lang === 'ne'
            ? 'संकलित वैदेशिक रोजगार विभाग (DOFE) का लट विवरण र पदहरू खोज्नुहोस्।'
            : 'Search collected Department of Foreign Employment (DOFE) reference lots. Multiple job roles per lot are displayed separately.'}
        </p>
      </div>

      <form
        onSubmit={handleSearch}
        className="bg-white rounded-2xl border border-[#E1E8ED] p-4 sm:p-5 grid sm:grid-cols-2 lg:grid-cols-6 gap-3 shadow-sm"
      >
        <input
          placeholder={lang === 'ne' ? 'लट नम्बर' : 'Lot Number'}
          value={filters.lot_no}
          onChange={(e) => setFilters({ ...filters, lot_no: e.target.value })}
          className="px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] text-sm"
        />
        <input
          placeholder={lang === 'ne' ? 'गन्तव्य देश' : 'Country'}
          value={filters.country}
          onChange={(e) => setFilters({ ...filters, country: e.target.value })}
          className="px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] text-sm"
        />
        <input
          placeholder={lang === 'ne' ? 'कम्पनी / रोजगारदाता' : 'Company / Employer'}
          value={filters.company}
          onChange={(e) => setFilters({ ...filters, company: e.target.value })}
          className="px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] text-sm"
        />
        <input
          placeholder={lang === 'ne' ? 'पद / सीप' : 'Job Position / Skill'}
          value={filters.skill}
          onChange={(e) => setFilters({ ...filters, skill: e.target.value })}
          className="px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] text-sm"
        />
        <input
          placeholder={lang === 'ne' ? 'मुद्रा (उदा. AED)' : 'Currency (e.g. AED)'}
          value={filters.currency}
          onChange={(e) => setFilters({ ...filters, currency: e.target.value })}
          className="px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] text-sm"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold"
        >
          <Search className="w-4 h-4" />
          <span>{lang === 'ne' ? 'खोज्नुहोस्' : 'Search'}</span>
        </button>
      </form>

      {data && !data.db_available && (
        <div className="p-4 rounded-xl bg-[#FFF7ED] border border-[#B76A18]/30 text-[#B76A18] flex items-start gap-3 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">DOFE Reference Database Unavailable</div>
            <p className="mt-0.5">{data.notice}</p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-44 rounded-2xl bg-white border border-[#E1E8ED] animate-pulse" />
          ))}
        </div>
      ) : data?.items?.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E1E8ED] p-10 text-center text-[#64748B]">
          No matching DOFE reference lots found.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {data?.items?.map((lot) => (
            <div key={lot.lot_no} className="bg-white rounded-2xl border border-[#E1E8ED] p-5 shadow-sm flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-[#EAF7F4] text-[#086467] text-xs font-bold">
                    Lot #{lot.lot_no}
                  </span>
                  <span className="text-xs text-[#64748B]">{lot.country_name || 'Country N/A'}</span>
                </div>
                <h2 className="font-bold text-[#10263A] line-clamp-2">{lot.company_name || 'Employer not listed'}</h2>
                {lot.recruitment_agency && (
                  <p className="text-xs text-[#64748B]">Agency: {lot.recruitment_agency}</p>
                )}
                <div className="pt-2 space-y-1">
                  <div className="text-xs font-semibold text-[#64748B] flex items-center gap-1">
                    <Briefcase className="w-3.5 h-3.5" />
                    <span>{lot.job_count} Role(s) in Lot:</span>
                  </div>
                  {lot.jobs.slice(0, 3).map((j) => (
                    <div key={j.job_key} className="text-xs flex justify-between gap-2 bg-[#F7F9FB] px-2.5 py-1.5 rounded-lg">
                      <span className="font-medium text-[#182532] truncate">{j.skill_name}</span>
                      <span className="text-[#087F83] font-semibold shrink-0">
                        {j.salary_text || 'N/A'} {j.currency || ''}
                      </span>
                    </div>
                  ))}
                  {lot.jobs.length > 3 && (
                    <div className="text-xs text-[#64748B]">+{lot.jobs.length - 3} more roles...</div>
                  )}
                </div>
              </div>
              <div className="pt-3 border-t border-[#E1E8ED] flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#64748B] flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {lot.retrieved_at ? new Date(lot.retrieved_at).toLocaleDateString() : 'Date unknown'}
                </span>
                <Link
                  to={`/references/${encodeURIComponent(lot.lot_no)}`}
                  className="text-sm font-semibold text-[#087F83] hover:text-[#086467]"
                >
                  View Lot Details →
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {data?.total > 12 && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-4 py-2 rounded-lg bg-white border border-[#E1E8ED] text-sm disabled:opacity-50"
          >
            Previous
          </button>
          <span className="text-sm text-[#64748B]">
            Page {page} of {Math.ceil(data.total / 12)}
          </span>
          <button
            type="button"
            disabled={page * 12 >= data.total}
            onClick={() => setPage((p) => p + 1)}
            className="px-4 py-2 rounded-lg bg-white border border-[#E1E8ED] text-sm disabled:opacity-50"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}

export function ReferenceDetailPage() {
  const { lot } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [detail, setDetail] = useState(null);
  const [cases, setCases] = useState([]);
  const [selectedCaseId, setSelectedCaseId] = useState('');
  const [linkingMsg, setLinkingMsg] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const res = await apiRequest(`/references/${encodeURIComponent(lot)}`);
        setDetail(res);
      } catch (err) {
        setDetail({ found: false, notice: err.message });
      } finally {
        setLoading(false);
      }
      if (user) {
        try {
          const myCases = await apiRequest('/cases');
          setCases(myCases);
          if (myCases.length > 0) setSelectedCaseId(String(myCases[0].id));
        } catch {
          // ignore
        }
      }
    })();
  }, [lot, user]);

  const handleLinkRole = async (jobKey) => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (!selectedCaseId) {
      navigate('/cases/create');
      return;
    }
    setLinkingMsg('');
    try {
      await apiRequest(`/cases/${selectedCaseId}/reference`, {
        method: 'POST',
        body: JSON.stringify({ lot_no: detail.lot_no, job_key: jobKey }),
      });
      setLinkingMsg('Linked! Redirecting to case comparison...');
      setTimeout(() => navigate(`/cases/${selectedCaseId}/comparison`), 700);
    } catch (err) {
      setLinkingMsg(err.message);
    }
  };

  if (loading) return <div className="max-w-5xl mx-auto p-8 text-[#64748B]">Loading DOFE lot details...</div>;

  if (!detail?.found) {
    return (
      <div className="max-w-3xl mx-auto p-8 space-y-4">
        <Link to="/references" className="inline-flex items-center gap-1.5 text-sm text-[#087F83] font-medium">
          <ArrowLeft className="w-4 h-4" /> Back to DOFE Search
        </Link>
        <div className="p-6 rounded-2xl bg-white border border-[#E1E8ED] text-[#64748B]">
          {detail?.notice || 'DOFE lot not found.'}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <Link to="/references" className="inline-flex items-center gap-1.5 text-sm text-[#087F83] font-medium">
        <ArrowLeft className="w-4 h-4" /> Back to DOFE Search
      </Link>

      <div className="bg-white rounded-2xl border border-[#E1E8ED] p-6 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="px-3 py-1 rounded-lg bg-[#EAF7F4] text-[#086467] text-xs font-bold">
              DOFE Lot #{detail.lot_no}
            </span>
            <h1 className="text-2xl font-bold text-[#10263A] mt-2">{detail.company_name || 'Employer not specified'}</h1>
            <p className="text-sm text-[#64748B]">
              Country: <strong>{detail.country_name || 'N/A'}</strong> • Agency:{' '}
              <strong>{detail.recruitment_agency || 'N/A'}</strong>
            </p>
          </div>
          {detail.source_url && (
            <a
              href={detail.source_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E1E8ED] text-xs font-semibold text-[#087F83] hover:bg-[#EAF7F4]/40"
            >
              <span>Official DOFE Source</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        <div className="p-3.5 rounded-xl bg-[#FFF7ED] border border-[#B76A18]/25 text-xs text-[#B76A18]">
          <strong>Data Freshness:</strong>{' '}
          {detail.freshness?.notice || 'Verify current open status on the official DOFE website.'}{' '}
          {detail.retrieved_at && `(Retrieved: ${new Date(detail.retrieved_at).toLocaleString()})`}
        </div>

        {user && cases.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E1E8ED]">
            <label className="text-sm font-medium text-[#10263A]">Compare role with case:</label>
            <select
              value={selectedCaseId}
              onChange={(e) => setSelectedCaseId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#E1E8ED] bg-white text-sm"
            >
              {cases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            {linkingMsg && <span className="text-sm font-medium text-[#087F83]">{linkingMsg}</span>}
          </div>
        )}
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-bold text-[#10263A]">
          Job Positions in Lot #{detail.lot_no} ({detail.jobs?.length || 0})
        </h2>
        {detail.jobs?.map((job) => (
          <div key={job.job_key} className="bg-white rounded-2xl border border-[#E1E8ED] p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#10263A]">{job.skill_name}</h3>
                <p className="text-sm text-[#087F83] font-semibold">
                  Salary: {job.salary_text || 'Not listed'} {job.currency || ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleLinkRole(job.job_key)}
                className="px-4 py-2 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold"
              >
                Compare This DOFE Reference With My Case
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-[#F7F9FB]">
                <div className="text-[#64748B]">Approved Male / Female</div>
                <div className="font-semibold text-[#10263A] mt-0.5">
                  {job.approved_male ?? 'N/A'} / {job.approved_female ?? 'N/A'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#F7F9FB]">
                <div className="text-[#64748B]">Contract Period</div>
                <div className="font-semibold text-[#10263A] mt-0.5">{job.contract_period || 'Not specified'}</div>
              </div>
              <div className="p-3 rounded-lg bg-[#F7F9FB]">
                <div className="text-[#64748B]">Accommodation / Food</div>
                <div className="font-semibold text-[#10263A] mt-0.5">
                  {job.accommodation || 'N/A'} / {job.food || 'N/A'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#F7F9FB]">
                <div className="text-[#64748B]">Service Charge Info</div>
                <div className="font-semibold text-[#10263A] mt-0.5">{job.service_charge || 'Not specified'}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
