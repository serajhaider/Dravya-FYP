import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';

export function OtpVerificationForm({ initialEmail = '', initialDevOtp = null }) {
  const { user, verifyOtp, resendOtp } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const safeNext = location.state?.next && location.state.next.startsWith('/') ? location.state.next : null;

  const [email, setEmail] = useState(initialEmail || user?.email || '');
  const [otpCode, setOtpCode] = useState('');
  const [devOtp, setDevOtp] = useState(initialDevOtp);
  const [cooldown, setCooldown] = useState(45);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleVerify = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    const cleaned = otpCode.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setError(t.auth?.validation?.otpLength || 'Please enter the full 6-digit OTP code.');
      return;
    }
    setBusy(true);
    try {
      await verifyOtp(email.trim().toLowerCase(), cleaned);
      navigate(safeNext || '/settings?welcome=1');
    } catch (err) {
      setError(err.message);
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
      setInfo(res.message || 'OTP resent.');
      if (res.dev_otp_preview) setDevOtp(res.dev_otp_preview);
      setCooldown(60);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-4">
      {devOtp && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium">
          {t.auth?.otpDevHint || 'Development preview OTP:'}{' '}
          <strong className="font-mono text-sm tracking-widest">{devOtp}</strong>
        </div>
      )}
      {error && <div className="p-3 rounded-lg bg-[#FEF2F2] text-[#C44848] text-sm">{error}</div>}
      {info && <div className="p-3 rounded-lg bg-[#EAF7F4] text-[#086467] text-sm">{info}</div>}

      <form onSubmit={handleVerify} className="space-y-4">
        {!initialEmail && !user?.email && (
          <div>
            <label className="block text-sm font-medium text-[#10263A] mb-1">
              {t.auth?.emailLabel || 'Email address'}
            </label>
            <input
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
            type="text"
            inputMode="numeric"
            maxLength={6}
            required
            placeholder="000000"
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className="w-full px-4 py-3 rounded-xl border border-[#E1E8ED] text-center font-mono text-xl tracking-[0.4em] focus:outline-none focus:ring-2 focus:ring-[#087F83]"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full py-3 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white font-semibold disabled:opacity-60"
        >
          {busy ? '...' : t.auth?.otpVerifyBtn || 'Verify & Activate Account'}
        </button>
      </form>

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
    </div>
  );
}
