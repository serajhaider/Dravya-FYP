import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { isValidEmail } from './emailValidation';

export function GoogleLoginButton({ autoOpen = false, onError }) {
  const { googleLogin } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const rawNext = params.get('next');
  const safeNext = rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : null;
  const [config, setConfig] = useState({ client_id: null, dev_mode: false });
  const [showDevModal, setShowDevModal] = useState(false);
  const [googleEmail, setGoogleEmail] = useState('');
  const [googleName, setGoogleName] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiRequest('/auth/google-config')
      .then((res) => setConfig(res))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (autoOpen && config.dev_mode && !config.client_id) {
      setShowDevModal(true);
    }
  }, [autoOpen, config]);

  const handleGoogleClick = () => {
    if (config.client_id && window.google?.accounts?.id) {
      window.google.accounts.id.initialize({
        client_id: config.client_id,
        callback: async (response) => {
          try {
            setBusy(true);
            const data = await googleLogin({ id_token: response.credential });
            navigate(data.user?.role === 'admin' ? '/admin' : safeNext || '/dashboard');
          } catch (err) {
            onError?.(err.message);
          } finally {
            setBusy(false);
          }
        },
      });
      window.google.accounts.id.prompt();
      return;
    }
    setShowDevModal(true);
  };

  const handleDevSubmit = async (e) => {
    e.preventDefault();
    if (!isValidEmail(googleEmail)) {
      onError?.(t.auth?.validation?.invalidEmail || 'Please enter a valid email address.');
      return;
    }
    setBusy(true);
    try {
      const data = await googleLogin({
        email: googleEmail.trim().toLowerCase(),
        full_name: googleName.trim() || googleEmail.split('@')[0],
      });
      setShowDevModal(false);
      navigate(data.user?.role === 'admin' ? '/admin' : safeNext || '/dashboard');
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleGoogleClick}
        disabled={busy}
        className="w-full py-2.5 px-4 rounded-xl border border-[#E1E8ED] bg-white hover:bg-[#F7F9FB] text-[#10263A] font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
      >
        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#EA4335"
            d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12S6.7 21.6 12 21.6c6.9 0 9.2-4.8 9.2-7.3 0-.5-.1-.9-.1-1.3H12z"
          />
        </svg>
        <span>{t.auth?.googleBtn || 'Continue with Google'}</span>
      </button>

      {showDevModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-2xl border border-[#E1E8ED] p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-[#10263A]">
              {t.auth?.googleDevTitle || 'Google Sign-In'}
            </h3>
            <p className="text-xs text-[#64748B]">
              {t.auth?.googleDevDesc || 'Enter your Google email and name to sign in and auto-create your profile.'}
            </p>
            <form onSubmit={handleDevSubmit} className="space-y-3">
              <input
                type="email"
                required
                placeholder="name@gmail.com"
                value={googleEmail}
                onChange={(e) => setGoogleEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] text-sm"
              />
              <input
                type="text"
                placeholder="Full Name"
                value={googleName}
                onChange={(e) => setGoogleName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] text-sm"
              />
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowDevModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-[#E1E8ED] text-sm font-semibold text-[#64748B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 py-2.5 rounded-xl bg-[#087F83] text-white text-sm font-semibold disabled:opacity-60"
                >
                  {busy ? '...' : 'Continue'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
