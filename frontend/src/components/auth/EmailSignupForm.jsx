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
          next: safeNext,
        },
      });
    } catch (err) {
      onError?.(
        err.status === 409
          ? t.auth?.accountExists || 'An account already uses this email. Sign in to resume verification.'
          : err.status === 503
            ? t.auth?.emailDeliveryUnavailable || 'Email delivery is unavailable. Try again later.'
            : err.message,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="auth-register-form">
      <div className="auth-register-fields">
        <div className="auth-field-group">
          <label htmlFor="signup-name" className="auth-label">
            {t.auth?.fullNameLabel || 'Full Name'}
          </label>
          <input
            id="signup-name"
            type="text"
            required
            minLength={2}
            autoComplete="name"
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            className="auth-input"
          />
        </div>
        <div className="auth-field-group">
          <label htmlFor="signup-email" className="auth-label">
            {t.auth?.emailLabel || 'Email address'}
          </label>
          <input
            id="signup-email"
            type="email"
            required
            autoComplete="email"
            inputMode="email"
            placeholder="name@gmail.com"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="auth-input"
          />
        </div>
        <div className="auth-field-group">
          <label htmlFor="signup-password" className="auth-label">
            {t.auth?.passwordLabel || 'Password'} (8+)
          </label>
          <input
            id="signup-password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            className="auth-input"
          />
        </div>
        <div className="auth-field-group">
          <label htmlFor="signup-confirm-password" className="auth-label">
            {t.auth?.confirmPasswordLabel || 'Confirm Password'}
          </label>
          <input
            id="signup-confirm-password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={form.confirmPassword}
            onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
            className="auth-input"
          />
        </div>
      </div>
      <button
        type="submit"
        disabled={busy}
        className="auth-submit btn-interactive"
      >
        {busy ? t.auth?.creatingAccount || 'Creating account…' : t.auth?.createAccount || t.nav.getStarted}
      </button>
    </form>
  );
}
