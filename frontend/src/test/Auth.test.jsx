import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../context/I18nContext';
import { apiRequest } from '../api/client';
import { OtpVerificationForm } from '../components/auth/OtpVerificationForm';

const authMocks = vi.hoisted(() => ({
  verifyOtp: vi.fn(),
  resendOtp: vi.fn(),
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => authMocks,
}));

describe('Browser authentication contracts', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    document.cookie = 'dravya_csrf=; Max-Age=0; path=/';
    authMocks.verifyOtp.mockReset();
    authMocks.resendOtp.mockReset();
  });

  it('uses the cookie session and CSRF header without storing or sending a bearer token', async () => {
    document.cookie = 'dravya_csrf=signed-test-challenge; path=/';
    const response = {
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ user: { id: 1 } }),
    };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(response);

    await apiRequest('/auth/login', { method: 'POST', body: JSON.stringify({}) });

    const [, options] = fetchMock.mock.calls[0];
    const headers = new Headers(options.headers);
    expect(options.credentials).toBe('include');
    expect(headers.get('X-CSRF-Token')).toBe('signed-test-challenge');
    expect(headers.has('Authorization')).toBe(false);
    expect(localStorage.getItem('dravya_token')).toBeNull();
    fetchMock.mockRestore();
  });

  it('masks the address and accepts Nepali digits in the one-time code field', async () => {
    sessionStorage.setItem('dravya_otp_expires_at', String(Date.now() + 10 * 60 * 1000));
    authMocks.verifyOtp.mockResolvedValue({ id: 1 });

    render(
      <I18nProvider>
        <MemoryRouter>
          <OtpVerificationForm initialEmail="sita@example.com" />
        </MemoryRouter>
      </I18nProvider>,
    );

    expect(screen.getByText('s***@example.com')).toBeInTheDocument();
    expect(screen.queryByText(/Development preview OTP/)).not.toBeInTheDocument();
    const codeField = screen.getByLabelText('6-Digit OTP Code');
    fireEvent.change(codeField, { target: { value: '१२३४५६' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify & Activate Account' }));

    await waitFor(() => expect(authMocks.verifyOtp).toHaveBeenCalledWith('sita@example.com', '123456'));
  });
});
