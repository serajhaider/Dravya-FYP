import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiRequest, getStoredToken, setStoredToken } from '../api/client';
import { useI18n } from './I18nContext';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const { setLang } = useI18n();

  const applyUserSession = (data) => {
    if (data?.access_token) setStoredToken(data.access_token);
    if (data?.user) {
      setUser(data.user);
      if (data.user.preferred_language === 'ne' || data.user.preferred_language === 'en') {
        setLang(data.user.preferred_language);
      }
    }
  };

  const refreshUser = async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiRequest('/auth/me');
      setUser(me);
      if (me?.preferred_language === 'ne' || me?.preferred_language === 'en') {
        setLang(me.preferred_language);
      }
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  const login = async (email, password) => {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    applyUserSession(data);
    return data.user;
  };

  const register = async (payload) => {
    return apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  };

  const verifyOtp = async (email, otpCode) => {
    const data = await apiRequest('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otp_code: otpCode }),
    });
    applyUserSession(data);
    return data.user;
  };

  const resendOtp = async (email) => {
    return apiRequest('/auth/resend-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  };

  const googleLogin = async (payload) => {
    const data = await apiRequest('/auth/google', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    applyUserSession(data);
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
    const data = await apiRequest('/auth/me/email-change/confirm', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
    applyUserSession(data);
    return data.user;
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
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore network error on logout
    }
    setStoredToken(null);
    setUser(null);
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
