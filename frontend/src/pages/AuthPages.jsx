import React, { useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../api/client';
import botanicalImage from '../assets/dravya-botanical-auth.jpg';
import { useI18n } from '../context/I18nContext';
import { EmailLoginForm } from '../components/auth/EmailLoginForm';
import { EmailSignupForm } from '../components/auth/EmailSignupForm';
import { GoogleLoginButton } from '../components/auth/GoogleLoginButton';
import { OtpVerificationForm } from '../components/auth/OtpVerificationForm';
import { BrandLogo } from '../components/layout/SiteHeader';

function AuthCard({ title, subtitle, variant = 'support', children }) {
  return (
    <section className={`auth-scene auth-scene--${variant}`}>
      <div
        className="auth-scene__image"
        style={{ backgroundImage: `url("${botanicalImage}")` }}
        aria-hidden="true"
      />
      <div className="auth-scene__card-wrap">
        <div className={`auth-card auth-card--${variant}`}>
          <div className="auth-card__brand">
            <BrandLogo />
          </div>
          <header className="auth-card__heading">
            <h1>{title}</h1>
            {subtitle && <p>{subtitle}</p>}
          </header>
          <div className="auth-card__content">{children}</div>
        </div>
      </div>
    </section>
  );
}

function AuthDivider({ label }) {
  return (
    <div className="auth-divider" role="separator" aria-label={label}>
      <span />
      <span className="auth-divider__label">{label}</span>
      <span />
    </div>
  );
}

export function LoginPage() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const next = params.get('next');
  const registerLink = next ? `/register?next=${encodeURIComponent(next)}` : '/register';
  const [error, setError] = useState('');

  return (
    <AuthCard
      title={t.auth?.loginTitle}
      subtitle={t.auth?.loginSubtitle}
      variant="login"
    >
      <div className="auth-flow">
        {error && <div role="alert" className="auth-error">{error}</div>}
        <EmailLoginForm onError={setError} />
        <AuthDivider label={t.auth?.orDivider || 'OR'} />
        <GoogleLoginButton onError={setError} />
        <p className="auth-switch">
          {t.auth?.noAccount || "Don't have an account?"}{' '}
          <Link to={registerLink}>{t.auth?.registerLink || t.nav.getStarted}</Link>
        </p>
      </div>
    </AuthCard>
  );
}

export function RegisterPage() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const next = params.get('next');
  const loginLink = next ? `/login?next=${encodeURIComponent(next)}` : '/login';
  const [error, setError] = useState('');

  return (
    <AuthCard
      title={t.auth?.signupTitle}
      subtitle={t.auth?.signupSubtitle}
      variant="register"
    >
      <div className="auth-flow">
        {error && <div role="alert" className="auth-error">{error}</div>}
        <EmailSignupForm onError={setError} />
        <AuthDivider label={t.auth?.orDivider || 'OR'} />
        <GoogleLoginButton onError={setError} />
        <p className="auth-switch">
          {t.auth?.haveAccount || 'Already have an account?'}{' '}
          <Link to={loginLink}>{t.nav.login}</Link>
        </p>
      </div>
    </AuthCard>
  );
}

export function VerifyOtpPage() {
  const { t } = useI18n();
  const location = useLocation();
  const email = location.state?.email || sessionStorage.getItem('dravya_pending_email') || '';

  return (
    <AuthCard
      title={t.auth?.otpTitle || 'Verify your email address'}
      subtitle={t.auth?.otpSubtitle || 'Enter the 6-digit code sent to your email address.'}
      variant="support"
    >
      <OtpVerificationForm initialEmail={email} />
    </AuthCard>
  );
}

export function ForgotPasswordPage() {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setMsg(t.auth?.resetRequested || res.message);
    } catch (err) {
      setError(
        err.status === 503
          ? t.auth?.emailDeliveryUnavailable || 'Email delivery is unavailable. Try again later.'
          : err.message,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard title={t.auth?.forgotTitle || 'Reset your password'} subtitle={t.auth?.forgotSubtitle || 'Enter your account email to request a password reset.'} variant="support">
      {msg ? (
        <div className="p-4 rounded-xl bg-[#EAF7F4] text-[#086467] text-sm space-y-3">
          <p>{msg}</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <div role="alert" className="p-3 rounded-xl bg-red-50 text-red-700 text-sm">{error}</div>}
          <input
            type="email"
            required
            placeholder={t.auth?.emailLabel || 'Email address'}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-4 focus:ring-teal-700/10 focus:border-teal-700"
          />
          <button
            type="submit"
            disabled={busy}
            className="btn-interactive w-full py-3 rounded-xl bg-[#087F83] text-white font-semibold shadow-lg shadow-teal-900/15 disabled:opacity-60"
          >
            {busy ? t.auth?.sendingReset || 'Sending…' : t.auth?.requestReset || 'Send reset link'}
          </button>
        </form>
      )}
    </AuthCard>
  );
}

export function ResetPasswordPage() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get('token') || '');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const res = await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, new_password: password }),
      });
      setMsg(res.message);
    } catch (e2) {
      setErr(e2.status === 400 ? t.auth?.invalidResetToken || 'The reset link is invalid or expired.' : e2.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard title={t.auth?.resetTitle || 'Choose a new password'} variant="support">
      {msg ? (
        <div className="p-4 rounded-xl bg-[#EAF7F4] text-[#086467] text-sm space-y-2">
          <div>{msg}</div>
          <Link to="/login" className="font-semibold underline">{t.auth?.goToLogin || 'Return to sign in'}</Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {err && <div className="p-3 rounded-lg bg-[#FEF2F2] text-[#C44848] text-sm">{err}</div>}
          <input
            required
            placeholder={t.auth?.resetToken || 'Reset token'}
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-4 focus:ring-teal-700/10 focus:border-teal-700"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder={t.auth?.newPassword || 'New password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-4 focus:ring-teal-700/10 focus:border-teal-700"
          />
          <button type="submit" disabled={busy} className="btn-interactive w-full py-3 rounded-xl bg-[#087F83] text-white font-semibold disabled:opacity-60">
            {busy ? t.auth?.updatingPassword || 'Updating password…' : t.auth?.updatePassword || 'Update password'}
          </button>
        </form>
      )}
    </AuthCard>
  );
}
