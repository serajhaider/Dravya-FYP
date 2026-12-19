import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';

const toEnglishDigits = (value) =>
  value.replace(/[०-९]/g, (digit) => String('०१२३४५६७८९'.indexOf(digit)));

const maskEmail = (email) => {
  const [name, domain] = email.split('@');
  if (!domain) return email;
  return `${name.slice(0, 1)}${'*'.repeat(Math.max(2, name.length - 1))}@${domain}`;
};

export function OtpVerificationForm({ initialEmail = '' }) {
  const { verifyOtp, resendOtp } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const safeNext = location.state?.next && location.state.next.startsWith('/') ? location.state.next : null;

  const [email, setEmail] = useState(
    initialEmail || sessionStorage.getItem('dravya_pending_email') || '',
  );
  const [otpCode, setOtpCode] = useState('');
  const [cooldown, setCooldown] = useState(() => {
    const resendAt = Number(sessionStorage.getItem('dravya_otp_resend_at') || 0);
    return Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
  });
  const [secondsRemaining, setSecondsRemaining] = useState(() => {
    const expiresAt = Number(sessionStorage.getItem('dravya_otp_expires_at') || 0);
    return Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
  });
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (cooldown <= 0 && secondsRemaining <= 0) return;
    const timer = setInterval(() => {
      setCooldown((c) => Math.max(0, c - 1));
      setSecondsRemaining((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown > 0, secondsRemaining > 0]);

  const handleVerify = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    const cleaned = toEnglishDigits(otpCode).replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setError(t.auth?.validation?.otpLength || 'Please enter the full 6-digit OTP code.');
      return;
    }
    setBusy(true);
    try {
      await verifyOtp(email.trim().toLowerCase(), cleaned);
      navigate(safeNext || '/dashboard');
    } catch (err) {
      setError(
        err.status === 400
          ? t.auth?.otpInvalid || 'That code is incorrect or expired. Request a new code and try again.'
          : err.status === 429
            ? t.auth?.otpRateLimited || 'Please wait before trying again.'
            : err.status === 503
              ? t.auth?.emailDeliveryUnavailable || 'Email delivery is unavailable. Try again later.'
              : err.message,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || !email) return;
    setError('');
    setInfo('');
    try {
      const res = await resendOtp(email.trim().toLowerCase());
      setInfo(t.auth?.otpSent || 'A new verification code was accepted for delivery.');
      const nextResendAt = Date.now() + (res.resend_after_seconds || 60) * 1000;
      sessionStorage.setItem('dravya_otp_resend_at', String(nextResendAt));
      sessionStorage.setItem('dravya_otp_expires_at', String(Date.now() + 10 * 60 * 1000));
      setCooldown(Math.ceil((nextResendAt - Date.now()) / 1000));
      setSecondsRemaining(10 * 60);
    } catch (err) {
      setError(
        err.status === 429
          ? t.auth?.otpRateLimited || 'Please wait before requesting another code.'
          : err.status === 503
            ? t.auth?.emailDeliveryUnavailable || 'Email delivery is unavailable. Try again later.'
            : err.message,
      );
    }
  };

  return (
    <div className="space-y-4">
      {error && <div className="p-3 rounded-lg bg-[#FEF2F2] text-[#C44848] text-sm">{error}</div>}
      {info && <div className="p-3 rounded-lg bg-[#EAF7F4] text-[#086467] text-sm">{info}</div>}

      <form onSubmit={handleVerify} className="space-y-4">
        {!email && (
          <div>
            <label htmlFor="verify-email" className="block text-sm font-medium text-[#10263A] mb-1">
              {t.auth?.emailLabel || 'Email address'}
            </label>
            <input
              id="verify-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED]"
            />
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-[#10263A] mb-1">
            {t.auth?.otpLabel || '6-Digit OTP Code'}
          </label>
          <input
            id="verify-otp-code"
            type="text"
            inputMode="numeric"
            maxLength={6}
            autoComplete="one-time-code"
            aria-label={t.auth?.otpLabel || '6-Digit OTP Code'}
            required
            placeholder="000000"
            value={otpCode}
            onChange={(e) => setOtpCode(toEnglishDigits(e.target.value).replace(/\D/g, '').slice(0, 6))}
            className="w-full px-4 py-3 rounded-xl border border-[#E1E8ED] text-center font-mono text-xl tracking-[0.4em] focus:outline-none focus:ring-2 focus:ring-[#087F83]"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full py-3 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white font-semibold disabled:opacity-60"
        >
          {busy ? t.auth?.verifyingOtp || 'Verifying…' : t.auth?.otpVerifyBtn || 'Verify & Activate Account'}
        </button>
      </form>

      <div className="text-center text-xs text-[#64748B]" role="status">
        {email && (
          <p>
            {t.auth?.codeSentTo || 'Verification code for'} <strong>{maskEmail(email)}</strong>
          </p>
        )}
        {secondsRemaining > 0
          ? `${t.auth?.otpExpiresIn || 'Code expires in'} ${Math.floor(secondsRemaining / 60)}:${String(secondsRemaining % 60).padStart(2, '0')}`
          : t.auth?.otpExpired || 'This code has expired. Request a new code.'}
      </div>

      <div className="flex items-center justify-between text-xs text-[#64748B] pt-1">
        <span>
          {cooldown > 0
            ? `${t.auth?.otpResendWait || 'Resend available in'} ${cooldown}s`
            : ''}
        </span>
        <button
          type="button"
          onClick={handleResend}
          disabled={cooldown > 0}
          className="font-semibold text-[#087F83] hover:underline disabled:opacity-50"
        >
          {t.auth?.otpResendBtn || 'Resend OTP'}
        </button>
      </div>
      <p className="text-center text-xs text-[#64748B]">
        <button
          type="button"
          onClick={() => navigate('/register')}
          className="font-semibold text-[#087F83] hover:underline"
        >
          {t.auth?.changeEmail || 'Change email address'}
        </button>
      </p>
    </div>
  );
}
