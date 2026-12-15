import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { isValidEmail } from './emailValidation';

export function EmailSignupForm({ onError }) {
  const { register } = useAuth();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const rawNext = params.get('next');
  const safeNext = rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : null;
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    confirmPassword: '',
    preferred_language: lang,
  });
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    onError?.('');

    if (form.full_name.trim().length < 2) {
      onError?.(t.auth?.validation?.nameShort || 'Please enter your full name.');
      return;
    }
    if (!isValidEmail(form.email)) {
      onError?.(t.auth?.validation?.invalidEmail || 'Please enter a valid email address.');
      return;
    }
    if (form.password.length < 8) {
      onError?.(t.auth?.validation?.passwordShort || 'Password must be at least 8 characters.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      onError?.(t.auth?.validation?.passwordMismatch || 'Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const res = await register({
        full_name: form.full_name.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        preferred_language: form.preferred_language,
      });
      navigate('/verify-otp', {
        state: {
          email: res.user?.email || form.email.trim().toLowerCase(),
          devOtpPreview: res.dev_otp_preview || null,
          next: safeNext,
        },
      });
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
          {t.auth?.fullNameLabel || 'Full Name'}
        </label>
        <input
          required
          minLength={2}
          value={form.full_name}
          onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] focus:outline-none focus:ring-2 focus:ring-[#087F83]"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-[#10263A] mb-1">
          {t.auth?.emailLabel || 'Email address'}
        </label>
        <input
          type="email"
          required
          placeholder="name@gmail.com"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] focus:outline-none focus:ring-2 focus:ring-[#087F83]"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-[#10263A] mb-1">
          {t.auth?.passwordLabel || 'Password'} (8+)
        </label>
        <input
          type="password"
          required
          minLength={8}
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] focus:outline-none focus:ring-2 focus:ring-[#087F83]"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-[#10263A] mb-1">
          {t.auth?.confirmPasswordLabel || 'Confirm Password'}
        </label>
        <input
          type="password"
          required
          minLength={8}
          value={form.confirmPassword}
          onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
          className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] focus:outline-none focus:ring-2 focus:ring-[#087F83]"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-[#10263A] mb-1">
          {t.auth?.languageLabel || 'Preferred Language'}
        </label>
        <select
          value={form.preferred_language}
          onChange={(e) => setForm({ ...form, preferred_language: e.target.value })}
          className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] bg-white focus:outline-none focus:ring-2 focus:ring-[#087F83]"
        >
          <option value="en">English</option>
          <option value="ne">नेपाली (Nepali)</option>
        </select>
      </div>
      <button
        type="submit"
        disabled={busy}
        className="w-full py-3 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white font-semibold transition-colors disabled:opacity-60"
      >
        {busy ? '...' : t.nav.getStarted}
      </button>
    </form>
  );
}
