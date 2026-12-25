import React, { useEffect, useRef, useState } from 'react';
import { LogOut } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { GoogleLoginButton } from '../components/auth/GoogleLoginButton';
import { ProfileForm } from '../components/auth/ProfileForm';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';

const fieldClass =
  'w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none focus:ring-4 focus:ring-teal-700/10 focus:border-teal-700';

function AccountSession() {
  const { t } = useI18n();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const dialog = useRef(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const signOut = async () => {
    setFailed(false);
    setBusy(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7 shadow-sm">
      <h2 className="font-bold text-lg text-[#10263A]">{t.profile.accountSession}</h2>
      <p className="mt-1 text-sm text-slate-500">{t.profile.signedIn}</p>
      <button
        type="button"
        className="mt-4 inline-flex items-center gap-2 rounded-xl border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50"
        onClick={() => { setFailed(false); dialog.current.showModal(); }}
      >
        <LogOut className="w-4 h-4" /> {t.nav.logout}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="sign-out-title"
        aria-describedby="sign-out-message"
        onCancel={(event) => { if (busy) event.preventDefault(); }}
        className="m-auto w-[min(25rem,90vw)] rounded-2xl p-6 shadow-xl backdrop:bg-slate-950/45"
      >
        <h2 id="sign-out-title" className="text-lg font-bold text-[#10263A]">{t.profile.signOutTitle}</h2>
        <p id="sign-out-message" className="mt-2 text-sm text-slate-600">{t.profile.signOutMessage}</p>
        {failed && <p role="alert" className="mt-3 text-sm text-red-700">{t.auth.logoutFailed}</p>}
        <div className="mt-6 flex justify-end gap-3 text-sm font-semibold">
          <button type="button" disabled={busy} onClick={() => dialog.current.close()} className="rounded-lg border border-slate-200 px-4 py-2">{t.profile.cancel}</button>
          <button type="button" disabled={busy} onClick={signOut} className="rounded-lg bg-red-700 px-4 py-2 text-white disabled:opacity-60">{t.nav.logout}</button>
        </div>
      </dialog>
    </section>
  );
}

export function SettingsPage() {
  const { t } = useI18n();
  const { user, requestEmailChange, confirmEmailChange, refreshUser } = useAuth();
  const [params, setParams] = useSearchParams();
  const [pwForm, setPwForm] = useState({ current_password: '', new_password: '' });
  const [emailForm, setEmailForm] = useState({ new_email: '', current_password: '' });
  const [sessions, setSessions] = useState([]);
  const [message, setMessage] = useState(
    params.get('welcome') === '1' ? 'Email verified. You can now update your profile.' : '',
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const confirmingToken = useRef(false);

  const loadSessions = async () => {
    try {
      setSessions(await apiRequest('/auth/sessions'));
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadSessions();
  }, []);

  const confirmEmail = async (token) => {
    setError('');
    setBusy(true);
    try {
      await confirmEmailChange(token);
      setMessage(t.profile?.emailChanged || 'Email address updated and verified.');
      setEmailForm({ new_email: '', current_password: '' });
      setParams({}, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const token = params.get('email_change_token');
    if (token && !confirmingToken.current) {
      confirmingToken.current = true;
      confirmEmail(token);
    }
  }, [params]);

  const handleRequestEmailChange = async (event) => {
    event.preventDefault();
    setMessage('');
    setError('');
    setBusy(true);
    try {
      const result = await requestEmailChange({
        new_email: emailForm.new_email.trim().toLowerCase(),
        ...(user?.has_password ? { current_password: emailForm.current_password } : {}),
      });
      setMessage(result.message || t.profile?.emailChangeSent || 'Check your new email for a confirmation link.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (event) => {
    event.preventDefault();
    setMessage('');
    setError('');
    setBusy(true);
    try {
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(pwForm),
      });
      setPwForm({ current_password: '', new_password: '' });
      setMessage(t.profile?.passwordChanged || 'Password changed successfully.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLink = async (idToken) => {
    await apiRequest('/auth/google/link', {
      method: 'POST',
      body: JSON.stringify({ id_token: idToken }),
    });
    await refreshUser();
    setMessage(t.profile?.googleLinked || 'Google account linked.');
  };

  const revokeSession = async (id) => {
    setError('');
    try {
      await apiRequest(`/auth/sessions/${id}`, { method: 'DELETE' });
      await loadSessions();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700">{t.nav?.settings || 'Settings'}</p>
        <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#10263A]">
          {t.profile?.title || 'Account Settings'}
        </h1>
      </div>
      {message && <div role="status" className="rounded-xl border border-teal-100 bg-teal-50 px-4 py-3 text-sm text-teal-900">{message}</div>}
      {error && <div role="alert" className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <ProfileForm onSaved={() => setMessage(t.profile?.profileSaved || 'Profile updated successfully.')} />

      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7 space-y-5 shadow-sm">
        <div>
          <h2 className="font-bold text-lg text-[#10263A]">{t.profile?.emailChangeTitle || 'Email address'}</h2>
          <p className="text-sm text-slate-500 mt-1">{user?.email}</p>
        </div>
        <form onSubmit={handleRequestEmailChange} className="grid sm:grid-cols-2 gap-3">
          <input
            type="email"
            required
            autoComplete="email"
            placeholder={t.profile?.newEmail || 'New email address'}
            value={emailForm.new_email}
            onChange={(event) => setEmailForm({ ...emailForm, new_email: event.target.value })}
            className={fieldClass}
          />
          {user?.has_password && (
            <input
              type="password"
              required
              autoComplete="current-password"
              placeholder={t.profile?.currentPassword || 'Confirm with your password'}
              value={emailForm.current_password}
              onChange={(event) => setEmailForm({ ...emailForm, current_password: event.target.value })}
              className={fieldClass}
            />
          )}
          <button type="submit" disabled={busy} className="btn-interactive sm:col-span-2 rounded-xl bg-[#10263A] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60 sm:w-fit">
            {busy ? '…' : t.profile?.changeEmail || 'Send verification link'}
          </button>
        </form>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7 space-y-5 shadow-sm">
        <div>
          <h2 className="font-bold text-lg text-[#10263A]">{t.profile?.passwordTitle || 'Password and security'}</h2>
          <p className="mt-1 text-sm text-slate-500">
            {user?.has_password
              ? (t.profile?.changePassword || 'Change password')
              : (t.profile?.googleOnlyPassword || 'This Google account does not use a password yet.')}
          </p>
        </div>
        {user?.has_password ? (
          <form onSubmit={handleChangePassword} className="grid sm:grid-cols-2 gap-3">
            <input
              type="password"
              required
              autoComplete="current-password"
              placeholder={t.profile?.currentPassword || 'Current password'}
              value={pwForm.current_password}
              onChange={(event) => setPwForm({ ...pwForm, current_password: event.target.value })}
              className={fieldClass}
            />
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              placeholder={t.auth?.newPassword || 'New password'}
              value={pwForm.new_password}
              onChange={(event) => setPwForm({ ...pwForm, new_password: event.target.value })}
              className={fieldClass}
            />
            <button type="submit" disabled={busy} className="btn-interactive sm:col-span-2 rounded-xl bg-[#087F83] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60 sm:w-fit">
              {busy ? '…' : t.profile?.changePassword || 'Change password'}
            </button>
          </form>
        ) : (
          <Link to="/forgot-password" className="inline-flex text-sm font-semibold text-teal-800 underline underline-offset-4">
            {t.profile?.setPassword || 'Set a password through email recovery'}
          </Link>
        )}
        {user?.has_google_identity ? (
          <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm font-medium text-slate-700">
            {t.profile?.googleLinked || 'Google account linked'}
          </div>
        ) : (
          <GoogleLoginButton
            label={t.profile?.googleLink || 'Link Google account'}
            onCredential={handleGoogleLink}
            onError={setError}
          />
        )}
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7 shadow-sm">
        <h2 className="font-bold text-lg text-[#10263A]">{t.profile?.sessionsTitle || 'Active sessions'}</h2>
        <div className="mt-3 divide-y divide-slate-100">
          {sessions.map((session) => (
            <div key={session.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-semibold text-slate-800">{session.user_agent || 'Browser session'}</div>
                <div className="mt-1 text-slate-500">
                  {session.ip_address || 'Unknown'} · {new Date(session.created_at).toLocaleString()}
                </div>
              </div>
              {session.revoked_at ? (
                <span className="text-slate-500">{t.profile?.revoked || 'Revoked'}</span>
              ) : (
                <button type="button" onClick={() => revokeSession(session.id)} className="rounded-lg border border-red-100 px-3 py-1.5 font-semibold text-red-700 hover:bg-red-50">
                  {t.profile?.revokeSession || 'Revoke'}
                </button>
              )}
            </div>
          ))}
          {!sessions.length && <p className="py-4 text-sm text-slate-500">{t.profile?.noSessions || 'No sessions to show.'}</p>}
        </div>
      </section>
      <AccountSession />
    </div>
  );
}
