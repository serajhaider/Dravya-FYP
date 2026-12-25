import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';

let googleScriptPromise;

function hasPixelRatioMismatch(entry) {
  const pixels = entry?.devicePixelContentBoxSize?.[0]?.inlineSize;
  // Allow for rounding to physical pixel boundaries on fractional displays.
  return pixels > 0 && Math.abs(pixels - entry.contentRect.width * window.devicePixelRatio) > 1;
}

function keepInlineGoogleButton(host) {
  // Chromium issue 590532657 crops cross-site frames during device emulation.
  // GIS first renders a working, keyboard-accessible button, then replaces it
  // with a personalized frame. Only skip that upgrade if the original is usable.
  const button = host.querySelector('[role="button"][tabindex="0"]');
  const frame = host.querySelector('iframe[src^="https://accounts.google.com/gsi/button"]');
  if (!button?.offsetWidth || !button.offsetHeight || frame?.offsetHeight !== 0) return;
  // The frame's own wrapper also has a keyboard target. Avoid an empty tab stop.
  const wrapper = frame.parentElement;
  if (wrapper.contains(button)) frame.remove();
  else wrapper.remove();
}

function loadGoogleIdentityScript(lang) {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (googleScriptPromise) return googleScriptPromise;

  googleScriptPromise = new Promise((resolve, reject) => {
    let script = document.querySelector('script[data-dravya-google-identity]');
    if (!script) {
      script = document.createElement('script');
      script.src = `https://accounts.google.com/gsi/client?hl=${lang}`;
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
  const { t, lang } = useI18n();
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
    let stopObserving;
    const host = buttonRef.current;

    const handleFailure = (error) => {
      if (!active) return;
      setState('failed');
      callbacksRef.current.onError?.(
        error.message || callbacksRef.current.t.auth?.googleLoadFailed || 'Google sign-in could not load. Try again.',
      );
    };

    const initializeButton = async () => {
      setState('loading');
      const config = await apiRequest('/auth/google-config');
      if (!active) return;
      if (!config.enabled || !config.client_id) {
        setState('unavailable');
        return;
      }

      await loadGoogleIdentityScript(lang);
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

      let renderedWidth;
      let usingInlineButton;
      const render = (entry) => {
        const width = Math.min(Math.floor(entry?.contentRect.width ?? host.clientWidth), 400);
        const inline = hasPixelRatioMismatch(entry);
        if (!active || !width || (width === renderedWidth && inline === usingInlineButton)) return;
        renderedWidth = width;
        usingInlineButton = inline;
        host.replaceChildren();
        try {
          window.google.accounts.id.renderButton(host, {
            theme: 'outline',
            locale: lang,
            size: 'large',
            text: onCredential ? 'signin_with' : 'continue_with',
            shape: 'rectangular',
            width,
            logo_alignment: 'left',
          });
          if (inline) keepInlineGoogleButton(host);
          setState('ready');
        } catch (error) {
          handleFailure(error);
        }
      };
      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(([entry]) => render(entry));
        let resolution;
        const measure = () => {
          // Changing displays or device presets can change DPR at the same CSS width.
          resolution = window.matchMedia?.(`(resolution: ${window.devicePixelRatio}dppx)`);
          resolution?.addEventListener?.('change', measure, { once: true });
          observer.disconnect();
          observer.observe(host);
        };
        measure();
        stopObserving = () => {
          resolution?.removeEventListener?.('change', measure);
          observer.disconnect();
        };
      } else {
        const resize = () => render();
        resize();
        window.addEventListener('resize', resize);
        stopObserving = () => window.removeEventListener('resize', resize);
      }
    };

    initializeButton().catch(handleFailure);

    return () => {
      active = false;
      stopObserving?.();
      host?.replaceChildren();
    };
  }, [lang]);

  return (
    <div className="grid min-w-0 grid-cols-1">
      {state === 'loading' && (
        <div className="auth-google-button col-start-1 row-start-1 opacity-60" role="status">
          {t.auth?.googleLoading || 'Loading Google sign-in…'}
        </div>
      )}
      <div
        ref={buttonRef}
        className="auth-google-host col-start-1 row-start-1"
        aria-hidden={state !== 'ready'}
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
      {busy && <p className="mt-2 text-center text-xs text-[#64748B]" role="status">{t.auth?.signingIn || 'Signing in…'}</p>}
    </div>
  );
}
