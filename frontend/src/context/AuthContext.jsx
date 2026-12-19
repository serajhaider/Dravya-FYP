import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import { useI18n } from './I18nContext';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const { setLang } = useI18n();

  const applyUser = (nextUser) => {
    setUser(nextUser);
    if (nextUser?.preferred_language === 'ne' || nextUser?.preferred_language === 'en') {
      setLang(nextUser.preferred_language);
    }
  };

  const rememberPendingEmail = (email) => {
    sessionStorage.setItem('dravya_pending_email', email);
    sessionStorage.setItem('dravya_otp_resend_at', String(Date.now() + 60 * 1000));
    sessionStorage.setItem('dravya_otp_expires_at', String(Date.now() + 10 * 60 * 1000));
  };

  const requireCurrentSession = async () => {
    const currentUser = await refreshUser();
    if (!currentUser) {
      throw new Error('Your sign-in could not be restored. Please try again.');
    }
    return currentUser;
  };

  const refreshUser = async () => {
    try {
      const me = await apiRequest('/auth/me');
      applyUser(me);
      return me;
    } catch (error) {
      applyUser(null);
      if (error.status !== 401) throw error;
      return null;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    refreshUser().catch(() => {
      if (active) applyUser(null);
    });
    return () => {
      active = false;
    };
  }, []);

  const login = async (email, password) => {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (data.otp_required) {
      applyUser(null);
      rememberPendingEmail(data.user.email);
      return data;
    }
    return requireCurrentSession();
  };

  const register = async (payload) => {
    const data = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    applyUser(null);
    rememberPendingEmail(data.user.email);
    return data;
  };

  const verifyOtp = async (email, otpCode) => {
    await apiRequest('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otp_code: otpCode }),
    });
    sessionStorage.removeItem('dravya_pending_email');
    sessionStorage.removeItem('dravya_otp_resend_at');
    sessionStorage.removeItem('dravya_otp_expires_at');
    return requireCurrentSession();
  };

  const resendOtp = async (email) => {
    const data = await apiRequest('/auth/resend-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    sessionStorage.setItem('dravya_pending_email', email);
    sessionStorage.setItem(
      'dravya_otp_resend_at',
      String(Date.now() + (data.resend_after_seconds || 60) * 1000),
    );
    sessionStorage.setItem('dravya_otp_expires_at', String(Date.now() + 10 * 60 * 1000));
    return data;
  };

  const googleLogin = async (payload) => {
    const data = await apiRequest('/auth/google', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (data.otp_required) {
      applyUser(null);
      rememberPendingEmail(data.user.email);
      return data;
    }
    await requireCurrentSession();
    return data;
  };

  const updateProfile = async (payload) => {
    const updated = await apiRequest('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    setUser(updated);
    if (updated?.preferred_language === 'ne' || updated?.preferred_language === 'en') {
      setLang(updated.preferred_language);
    }
    return updated;
  };

  const requestEmailChange = async (payload) => {
    return apiRequest('/auth/me/email-change', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  };

  const confirmEmailChange = async (token) => {
    await apiRequest('/auth/me/email-change/confirm', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
    return refreshUser();
  };

  const updateProfilePhoto = async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    const updated = await apiRequest('/auth/me/profile-photo', {
      method: 'POST',
      body: formData,
    });
    setUser(updated);
    return updated;
  };

  const removeProfilePhoto = async () => {
    const updated = await apiRequest('/auth/me/profile-photo', { method: 'DELETE' });
    setUser(updated);
    return updated;
  };

  const logout = async () => {
    await apiRequest('/auth/logout', { method: 'POST' });
    sessionStorage.removeItem('dravya_pending_email');
    sessionStorage.removeItem('dravya_otp_resend_at');
    sessionStorage.removeItem('dravya_otp_expires_at');
    applyUser(null);
  };

  const updateLanguagePreference = async (nextLang) => {
    setLang(nextLang);
    if (user) {
      try {
        const updated = await apiRequest('/auth/me', {
          method: 'PATCH',
          body: JSON.stringify({ preferred_language: nextLang }),
        });
        setUser(updated);
      } catch {
        // local preference still saved
      }
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        verifyOtp,
        resendOtp,
        googleLogin,
        updateProfile,
        requestEmailChange,
        confirmEmailChange,
        updateProfilePhoto,
        removeProfilePhoto,
        logout,
        refreshUser,
        setUser,
        updateLanguagePreference,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
