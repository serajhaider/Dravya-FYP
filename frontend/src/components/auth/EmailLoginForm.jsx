import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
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
  const [passwordVisible, setPasswordVisible] = useState(false);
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
      const result = await login(email.trim().toLowerCase(), password);
      if (result.otp_required) {
        navigate('/verify-otp', { state: { email: result.user.email, next: safeNext } });
        return;
      }
      const user = result;
      navigate(user.role === 'admin' ? '/admin' : safeNext || '/dashboard');
    } catch (err) {
      onError?.(
        err.status === 401
          ? t.auth?.invalidCredentials || 'Invalid email or password.'
          : err.status === 403
            ? t.auth?.inactiveAccount || 'This account is unavailable. Contact support.'
            : err.message,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="auth-login-form">
      <div className="auth-field-group">
        <label htmlFor="login-email" className="auth-label">
          {t.auth?.emailLabel || 'Email address'}
        </label>
        <input
          id="login-email"
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          placeholder="name@gmail.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="auth-input"
        />
      </div>
      <div className="auth-field-group">
        <div className="auth-field-heading">
          <label htmlFor="login-password" className="auth-label">
            {t.auth?.passwordLabel || 'Password'}
          </label>
          <Link to="/forgot-password" className="auth-forgot-link">
            {t.auth?.forgotPasswordLink || 'Forgot password?'}
          </Link>
        </div>
        <div className="auth-password-wrap">
          <input
            id="login-password"
            type={passwordVisible ? 'text' : 'password'}
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="auth-input auth-input--password"
          />
          <button
            type="button"
            className="auth-password-toggle"
            onClick={() => setPasswordVisible((visible) => !visible)}
            aria-label={
              passwordVisible
                ? t.auth?.hidePassword || 'Hide password'
                : t.auth?.showPassword || 'Show password'
            }
            aria-pressed={passwordVisible}
          >
            {passwordVisible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          </button>
        </div>
      </div>
      <button
        type="submit"
        disabled={busy}
        className="auth-submit btn-interactive"
      >
        {busy ? t.auth?.signingIn || 'Signing in…' : t.nav.login}
      </button>
    </form>
  );
}
