import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';

let googleScriptPromise;

function loadGoogleIdentityScript() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (googleScriptPromise) return googleScriptPromise;

  googleScriptPromise = new Promise((resolve, reject) => {
    let script = document.querySelector('script[data-dravya-google-identity]');
    if (!script) {
      script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.dataset.dravyaGoogleIdentity = 'true';
      document.head.appendChild(script);
    }
    script.addEventListener('load', resolve, { once: true });
    script.addEventListener('error', () => reject(new Error('Google sign-in could not load. Check your connection and try again.')), {
      once: true,
    });
  }).catch((error) => {
    googleScriptPromise = null;
    throw error;
  });

  return googleScriptPromise;
}

export function GoogleLoginButton({ onError, onCredential, label }) {
  const { googleLogin } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const rawNext = params.get('next');
  const safeNext = rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : null;
  const buttonRef = useRef(null);
  const busyRef = useRef(false);
  const callbacksRef = useRef({});
  const [state, setState] = useState('loading');
  const [busy, setBusy] = useState(false);

  callbacksRef.current = { onError, onCredential, googleLogin, navigate, safeNext, t };

  useEffect(() => {
    let active = true;

    const initializeButton = async () => {
      const config = await apiRequest('/auth/google-config');
      if (!active) return;
      if (!config.enabled || !config.client_id) {
        setState('unavailable');
        return;
      }

      await loadGoogleIdentityScript();
      if (!active) return;
      if (!window.google?.accounts?.id || !buttonRef.current) {
        throw new Error(t.auth?.googleLoadFailed || 'Google sign-in could not load. Check your connection and try again.');
      }

      window.google.accounts.id.initialize({
        client_id: config.client_id,
        callback: async (response) => {
          const callbacks = callbacksRef.current;
          if (busyRef.current) return;
          if (!response?.credential) {
            callbacks.onError?.(callbacks.t.auth?.googleCredentialMissing || 'Google did not return a sign-in credential. Try again.');
            return;
          }
          busyRef.current = true;
          setBusy(true);
          try {
            if (callbacks.onCredential) {
              await callbacks.onCredential(response.credential);
            } else {
              const result = await callbacks.googleLogin({ id_token: response.credential });
              if (result.otp_required) {
                callbacks.navigate('/verify-otp', { state: { email: result.user.email } });
              } else {
                callbacks.navigate(
                  result.user?.role === 'admin' ? '/admin' : callbacks.safeNext || '/dashboard',
                );
              }
            }
          } catch (error) {
            callbacks.onError?.(error.message);
          } finally {
            busyRef.current = false;
            setBusy(false);
          }
        },
        error_callback: (error) => {
          const callbacks = callbacksRef.current;
          if (error?.type === 'popup_closed') {
            callbacks.onError?.(callbacks.t.auth?.googleCancelled || 'Google sign-in was cancelled.');
          } else {
            callbacks.onError?.(callbacks.t.auth?.googlePopupBlocked || 'Google sign-in popup was blocked. Allow popups and try again.');
          }
        },
      });

      buttonRef.current.replaceChildren();
      window.google.accounts.id.renderButton(buttonRef.current, {
        theme: 'outline',
        size: 'large',
        text: onCredential ? 'signin_with' : 'continue_with',
        shape: 'rectangular',
        width: Math.min(buttonRef.current.clientWidth || 320, 400),
        logo_alignment: 'left',
      });
      setState('ready');
    };

    initializeButton().catch((error) => {
      if (!active) return;
      setState('failed');
      callbacksRef.current.onError?.(
        error.message || callbacksRef.current.t.auth?.googleLoadFailed || 'Google sign-in could not load. Try again.',
      );
    });

    return () => {
      active = false;
      buttonRef.current?.replaceChildren();
    };
  }, []);

  return (
    <div className="space-y-2">
      {state === 'loading' && (
        <div className="auth-google-button opacity-60" role="status">
          {t.auth?.googleLoading || 'Loading Google sign-in…'}
        </div>
      )}
      <div
        ref={buttonRef}
        className={state === 'ready' ? '' : 'hidden'}
        aria-label={label || t.auth?.googleBtn || 'Continue with Google'}
      />
      {state === 'unavailable' && (
        <p className="auth-google-unavailable" role="status">
          {t.auth?.googleUnavailable || 'Google sign-in is not configured.'}
        </p>
      )}
      {state === 'failed' && (
        <p className="auth-google-unavailable" role="status">
          {t.auth?.googleLoadFailed || 'Google sign-in could not load. Try again.'}
        </p>
      )}
      {busy && <p className="text-center text-xs text-[#64748B]" role="status">{t.auth?.signingIn || 'Signing in…'}</p>}
    </div>
  );
}
