import React, { useEffect, useState } from 'react';
import { Link, Navigate, Outlet, useLocation, useParams } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';

export function CaseAccess() {
  const { caseId } = useParams();
  const { user } = useAuth();
  const { lang } = useI18n();
  const location = useLocation();
  const ne = lang === 'ne';
  const [attempt, retry] = useState(0);
  const [access, setAccess] = useState(null);
  const key = [user.id, caseId, location.pathname, attempt].join('/');
  useEffect(() => {
    const controller = new AbortController();
    if (!/^[1-9]\d*$/.test(caseId)) {
      setAccess({ key, status: 404 });
      return;
    }
    apiRequest('/cases/' + caseId, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setAccess({ key, status: 200, data }); })
      .catch(err => { if (!controller.signal.aborted) setAccess({ key, status: err.status || 503 }); });
    return () => controller.abort();
  }, [caseId, key]);
  if (access?.key !== key) return <p role="status">{ne ? 'केस जाँचिँदै छ…' : 'Checking case access…'}</p>;
  if (access.status === 200) return <Outlet key={key} context={{ caseData: access.data, fail: err => setAccess({ key, status: err.status || 503 }) }} />;
  if (access.status === 401) return <Navigate replace to={'/login?next=' + encodeURIComponent(location.pathname)} />;
  const unavailable = [403, 404, 422].includes(access.status);
  return <section role="alert" className="mx-auto mt-8 max-w-xl space-y-4 rounded-2xl border border-line bg-white p-6 shadow-sm">
    <h1 className="text-xl font-bold text-navy">{unavailable
      ? (ne ? 'केस उपलब्ध छैन' : 'Case unavailable')
      : (ne ? 'केस खोल्न सकिएन' : 'Could not load this case')}</h1>
    <p className="text-slate-600">{unavailable
      ? (ne ? 'आफ्नो सूचीबाट केस छान्नुहोस्।' : 'Choose a case from your verification list.')
      : (ne ? 'जडान जाँचेर फेरि प्रयास गर्नुहोस्।' : 'Check your connection and try again.')}</p>
    <div className="flex flex-wrap items-center gap-4">
      {!unavailable && <button className="font-semibold text-teal" onClick={() => retry(x => x + 1)}>{ne ? 'फेरि प्रयास गर्नुहोस्' : 'Retry'}</button>}
      <Link className="rounded-lg bg-teal px-4 py-2 font-semibold text-white" to="/cases">{ne ? 'मेरा प्रमाणीकरण केसहरू' : 'My Verification Cases'}</Link>
    </div>
  </section>;
}
