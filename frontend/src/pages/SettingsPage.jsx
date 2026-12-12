import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { ProfileForm } from '../components/auth/ProfileForm';
import { useI18n } from '../context/I18nContext';

export function SettingsPage() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const [pwForm, setPwForm] = useState({ current_password: '', new_password: '' });
  const [sessions, setSessions] = useState([]);
  const [msg, setMsg] = useState(
    params.get('welcome') === '1'
      ? 'Email verified! Complete your profile details below.'
      : ''
  );
  const [err, setErr] = useState('');

  const loadSessions = async () => {
    try {
      const res = await apiRequest('/auth/sessions');
      setSessions(res);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadSessions();
  }, []);

  const handleChangePw = async (e) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(pwForm),
      });
      setPwForm({ current_password: '', new_password: '' });
      setMsg('Password changed successfully.');
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const revokeSession = async (id) => {
    await apiRequest(`/auth/sessions/${id}`, { method: 'DELETE' });
    loadSessions();
  };

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold text-[#10263A]">{t.profile?.title || 'Account Settings'}</h1>
      {msg && <div className="p-3 rounded-xl bg-[#EAF7F4] text-[#086467] text-sm">{msg}</div>}
      {err && <div className="p-3 rounded-xl bg-[#FEF2F2] text-[#C44848] text-sm">{err}</div>}

      <ProfileForm onSaved={() => setMsg('Profile updated successfully.')} />

      <form onSubmit={handleChangePw} className="bg-white rounded-2xl border border-[#E1E8ED] p-6 space-y-4 shadow-sm">
        <h2 className="font-bold text-[#10263A]">Change Password</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <input
            type="password"
            required
            placeholder="Current password"
            value={pwForm.current_password}
            onChange={(e) => setPwForm({ ...pwForm, current_password: e.target.value })}
            className="px-3.5 py-2 rounded-xl border border-[#E1E8ED] text-sm"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="New password (min 8 chars)"
            value={pwForm.new_password}
            onChange={(e) => setPwForm({ ...pwForm, new_password: e.target.value })}
            className="px-3.5 py-2 rounded-xl border border-[#E1E8ED] text-sm"
          />
        </div>
        <button type="submit" className="px-4 py-2 rounded-xl bg-[#10263A] text-white text-sm font-semibold">
          Update Password
        </button>
      </form>

      <div className="bg-white rounded-2xl border border-[#E1E8ED] p-6 space-y-3 shadow-sm">
        <h2 className="font-bold text-[#10263A]">Active & Recent Sessions</h2>
        <div className="divide-y divide-[#E1E8ED]">
          {sessions.map((s) => (
            <div key={s.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
              <div>
                <div className="font-medium text-[#10263A] truncate max-w-md">{s.user_agent || 'Browser session'}</div>
                <div className="text-[#64748B]">
                  IP: {s.ip_address || 'Unknown'} • Created: {new Date(s.created_at).toLocaleString()}
                </div>
              </div>
              {s.revoked_at ? (
                <span className="text-[#64748B]">Revoked</span>
              ) : (
                <button
                  type="button"
                  onClick={() => revokeSession(s.id)}
                  className="px-2.5 py-1 rounded-lg border border-[#E1E8ED] text-[#C44848] font-semibold"
                >
                  Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
