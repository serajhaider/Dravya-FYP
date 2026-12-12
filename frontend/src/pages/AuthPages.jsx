import React, { useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useI18n } from '../context/I18nContext';
import { EmailLoginForm } from '../components/auth/EmailLoginForm';
import { EmailSignupForm } from '../components/auth/EmailSignupForm';
import { GoogleLoginButton } from '../components/auth/GoogleLoginButton';
import { OtpVerificationForm } from '../components/auth/OtpVerificationForm';

function AuthCard({ title, subtitle, children }) {
  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white rounded-2xl border border-[#E1E8ED] p-7 sm:p-8 shadow-sm space-y-6">
        <div className="text-center space-y-2">
          <div className="w-11 h-11 rounded-xl bg-[#087F83] text-white flex items-center justify-center mx-auto shadow-sm">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-[#10263A]">{title}</h1>
          {subtitle && <p className="text-sm text-[#64748B]">{subtitle}</p>}
        </div>
        {children}
      </div>
    </div>
  );
}

export function LoginPage() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const [error, setError] = useState('');
  const autoGoogle = params.get('google') === '1';

  return (
    <AuthCard title={t.auth?.loginTitle} subtitle={t.auth?.loginSubtitle}>
      {error && <div className="p-3 rounded-lg bg-[#FEF2F2] text-[#C44848] text-sm">{error}</div>}
      <GoogleLoginButton autoOpen={autoGoogle} onError={setError} />
      <div className="relative flex items-center justify-center">
        <span className="border-t border-[#E1E8ED] w-full" />
        <span className="bg-white px-3 text-xs font-semibold text-[#64748B]">
          {t.auth?.orDivider || 'OR'}
        </span>
        <span className="border-t border-[#E1E8ED] w-full" />
      </div>
      <EmailLoginForm onError={setError} />
      <p className="text-center text-sm text-[#64748B]">
        {t.auth?.noAccount || "Don't have an account?"}{' '}
        <Link to="/register" className="text-[#087F83] font-semibold hover:underline">
          {t.nav.signup || t.nav.getStarted}
        </Link>
      </p>
    </AuthCard>
  );
}

export function RegisterPage() {
  const { t } = useI18n();
  const [error, setError] = useState('');

  return (
    <AuthCard title={t.auth?.signupTitle} subtitle={t.auth?.signupSubtitle}>
      {error && <div className="p-3 rounded-lg bg-[#FEF2F2] text-[#C44848] text-sm">{error}</div>}
      <GoogleLoginButton onError={setError} />
      <div className="relative flex items-center justify-center">
        <span className="border-t border-[#E1E8ED] w-full" />
        <span className="bg-white px-3 text-xs font-semibold text-[#64748B]">
          {t.auth?.orDivider || 'OR'}
        </span>
        <span className="border-t border-[#E1E8ED] w-full" />
      </div>
      <EmailSignupForm onError={setError} />
      <p className="text-center text-sm text-[#64748B]">
        {t.auth?.haveAccount || 'Already have an account?'}{' '}
        <Link to="/login" className="text-[#087F83] font-semibold hover:underline">
          {t.nav.login}
        </Link>
      </p>
    </AuthCard>
  );
}

export function VerifyOtpPage() {
  const { t } = useI18n();
  const location = useLocation();
  const email = location.state?.email || '';
  const devOtpPreview = location.state?.devOtpPreview || null;

  return (
    <AuthCard
      title={t.auth?.otpTitle || 'Verify your email address'}
      subtitle={`${t.auth?.otpSubtitle || 'Enter the 6-digit code sent to'} ${email || ''}`}
    >
      <OtpVerificationForm initialEmail={email} initialDevOtp={devOtpPreview} />
    </AuthCard>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    const res = await apiRequest('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    setMsg(res.message);
  };

  return (
    <AuthCard title="Reset Password" subtitle="Enter your account email to request a password reset.">
      {msg ? (
        <div className="p-4 rounded-xl bg-[#EAF7F4] text-[#086467] text-sm">{msg}</div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="email"
            required
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED]"
          />
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-[#087F83] text-white font-semibold"
          >
            Request Reset
          </button>
        </form>
      )}
    </AuthCard>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get('token') || '');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const res = await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, new_password: password }),
      });
      setMsg(res.message);
    } catch (e2) {
      setErr(e2.message);
    }
  };

  return (
    <AuthCard title="Set New Password">
      {msg ? (
        <div className="p-4 rounded-xl bg-[#EAF7F4] text-[#086467] text-sm space-y-2">
          <div>{msg}</div>
          <Link to="/login" className="font-semibold underline">Go to Login</Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {err && <div className="p-3 rounded-lg bg-[#FEF2F2] text-[#C44848] text-sm">{err}</div>}
          <input
            required
            placeholder="Reset token"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED]"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="New password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED]"
          />
          <button type="submit" className="w-full py-3 rounded-xl bg-[#087F83] text-white font-semibold">
            Update Password
          </button>
        </form>
      )}
    </AuthCard>
  );
}
