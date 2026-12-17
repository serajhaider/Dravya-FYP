import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';

export function GoogleLoginButton({ autoOpen = false, onError, onCredential, label }) {
  const { googleLogin } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const rawNext = params.get('next');
  const safeNext = rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : null;
  const [config, setConfig] = useState({ client_id: null, enabled: false });
  const [busy, setBusy] = useState(false);
  const [configLoaded, setConfigLoaded] = useState(false);

  useEffect(() => {
    apiRequest('/auth/google-config')
      .then(setConfig)
      .catch(() => setConfig({ client_id: null, enabled: false }))
      .finally(() => setConfigLoaded(true));
  }, []);

  const handleGoogleClick = () => {
    if (!config.enabled || !config.client_id) {
      onError?.(t.auth?.googleUnavailable || 'Google sign-in is not configured.');
      return;
    }
    if (!window.google?.accounts?.id) {
      onError?.('Google sign-in could not load. Check your connection and try again.');
      return;
    }

    window.google.accounts.id.initialize({
      client_id: config.client_id,
      callback: async (response) => {
        if (!response?.credential) {
          onError?.('Google did not return a sign-in credential. Please try again.');
          return;
        }
        setBusy(true);
        try {
          if (onCredential) {
            await onCredential(response.credential);
          } else {
            const data = await googleLogin({ id_token: response.credential });
            navigate(data.user?.role === 'admin' ? '/admin' : safeNext || '/dashboard');
          }
        } catch (err) {
          onError?.(err.message);
        } finally {
          setBusy(false);
        }
      },
    });
    window.google.accounts.id.prompt();
  };

  useEffect(() => {
    if (autoOpen && configLoaded && config.enabled) handleGoogleClick();
  }, [autoOpen, configLoaded, config.enabled]);

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handleGoogleClick}
        disabled={busy || (configLoaded && !config.enabled)}
        className="auth-google-button btn-interactive"
      >
        <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.09-1.92 3.27-4.75 3.27-8.1Z" />
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.65l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.15v2.84A11 11 0 0 0 12 23Z" />
          <path fill="#FBBC05" d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.15a11 11 0 0 0 0 9.9l3.69-2.84Z" />
          <path fill="#EA4335" d="M12 4.36c1.62 0 3.06.56 4.21 1.65l3.15-3.15C17.45 1.09 14.97 0 12 0A11 11 0 0 0 2.15 7.05l3.69 2.84C6.71 7.29 9.14 4.36 12 4.36Z" />
        </svg>
        <span>{busy ? '…' : label || t.auth?.googleBtn || 'Continue with Google'}</span>
      </button>
      {configLoaded && !config.enabled && (
        <p className="auth-google-unavailable" role="status">
          {t.auth?.googleUnavailable || 'Google sign-in is not configured.'}
        </p>
      )}
    </div>
  );
}
