import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { isValidEmail } from './emailValidation';

export function EmailLoginForm({ onError }) {
  const { login } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const rawNext = params.get('next');
  const safeNext = rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : null;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    onError?.('');
    if (!isValidEmail(email)) {
      onError?.(t.auth?.validation?.invalidEmail || 'Please enter a valid email address.');
      return;
    }
    setBusy(true);
    try {
      const user = await login(email.trim().toLowerCase(), password);
      if (user.auth_provider === 'email' && !user.email_verified_at && user.role !== 'admin') {
        navigate('/verify-otp', { state: { email: user.email, next: safeNext } });
        return;
      }
      navigate(user.role === 'admin' ? '/admin' : safeNext || '/dashboard');
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-[#10263A] mb-1">
          {t.auth?.emailLabel || 'Email address'}
        </label>
        <input
          type="email"
          required
          placeholder="name@gmail.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] focus:outline-none focus:ring-2 focus:ring-[#087F83]"
        />
      </div>
      <div>
        <div className="flex justify-between items-center mb-1">
          <label className="text-sm font-medium text-[#10263A]">
            {t.auth?.passwordLabel || 'Password'}
          </label>
          <Link to="/forgot-password" className="text-xs text-[#087F83] hover:underline">
            {t.auth?.forgotPasswordLink || 'Forgot password?'}
          </Link>
        </div>
        <input
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] focus:outline-none focus:ring-2 focus:ring-[#087F83]"
        />
      </div>
      <button
        type="submit"
        disabled={busy}
        className="w-full py-3 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white font-semibold transition-colors disabled:opacity-60"
      >
        {busy ? '...' : t.nav.login}
      </button>
    </form>
  );
}
