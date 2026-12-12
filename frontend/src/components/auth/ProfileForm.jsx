import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';

export function ProfileForm({ onSaved }) {
  const { user, updateProfile } = useAuth();
  const { t } = useI18n();

  const [form, setForm] = useState({
    full_name: user?.full_name || '',
    phone_number: user?.phone_number || '',
    gender: user?.gender || '',
    district: user?.district || '',
    preferred_language: user?.preferred_language || 'en',
    worker_type: user?.worker_type || 'worker',
    avatar_url: user?.avatar_url || '',
  });
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await updateProfile(form);
      onSaved?.();
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-[#E1E8ED] p-6 space-y-5 shadow-sm">
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-bold text-[#10263A]">{t.profile?.title || 'Profile & Account Settings'}</h2>
        <span className="px-2.5 py-1 rounded-full bg-[#EAF7F4] text-[#087F83] text-xs font-semibold capitalize">
          {t.profile?.providerBadge || 'Sign-in Method'}: {user?.auth_provider || 'email'}
        </span>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-[#64748B] mb-1">
            {t.profile?.fullName || 'Full Name'}
          </label>
          <input
            required
            minLength={2}
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            className="w-full px-3.5 py-2 rounded-xl border border-[#E1E8ED] text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#64748B] mb-1">
            {t.profile?.email || 'Email Address'}
          </label>
          <input
            disabled
            value={user?.email || ''}
            className="w-full px-3.5 py-2 rounded-xl border border-[#E1E8ED] bg-[#F7F9FB] text-[#64748B] text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#64748B] mb-1">
            {t.profile?.phone || 'Phone Number'}
          </label>
          <input
            placeholder="+977 98..."
            value={form.phone_number}
            onChange={(e) => setForm({ ...form, phone_number: e.target.value })}
            className="w-full px-3.5 py-2 rounded-xl border border-[#E1E8ED] text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#64748B] mb-1">
            {t.profile?.district || 'District / Address (Optional)'}
          </label>
          <input
            placeholder="e.g. Kathmandu, Jhapa, Rupandehi"
            value={form.district}
            onChange={(e) => setForm({ ...form, district: e.target.value })}
            className="w-full px-3.5 py-2 rounded-xl border border-[#E1E8ED] text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#64748B] mb-1">
            {t.profile?.gender || 'Gender (Optional)'}
          </label>
          <select
            value={form.gender}
            onChange={(e) => setForm({ ...form, gender: e.target.value })}
            className="w-full px-3.5 py-2 rounded-xl border border-[#E1E8ED] bg-white text-sm"
          >
            <option value="">—</option>
            <option value="female">Female</option>
            <option value="male">Male</option>
            <option value="other">Other</option>
            <option value="prefer_not_to_say">Prefer not to say</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#64748B] mb-1">
            {t.profile?.workerType || 'Account Role'}
          </label>
          <select
            value={form.worker_type}
            onChange={(e) => setForm({ ...form, worker_type: e.target.value })}
            className="w-full px-3.5 py-2 rounded-xl border border-[#E1E8ED] bg-white text-sm"
          >
            <option value="worker">{t.profile?.workerTypes?.worker || 'Migrant Worker'}</option>
            <option value="family">{t.profile?.workerTypes?.family || 'Family Member'}</option>
            <option value="other">{t.profile?.workerTypes?.other || 'Other'}</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#64748B] mb-1">
            {t.profile?.preferredLanguage || 'Preferred Language'}
          </label>
          <select
            value={form.preferred_language}
            onChange={(e) => setForm({ ...form, preferred_language: e.target.value })}
            className="w-full px-3.5 py-2 rounded-xl border border-[#E1E8ED] bg-white text-sm"
          >
            <option value="en">English</option>
            <option value="ne">नेपाली (Nepali)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#64748B] mb-1">
            {t.profile?.avatarUrl || 'Profile Photo URL (Optional)'}
          </label>
          <input
            type="url"
            placeholder="https://..."
            value={form.avatar_url}
            onChange={(e) => setForm({ ...form, avatar_url: e.target.value })}
            className="w-full px-3.5 py-2 rounded-xl border border-[#E1E8ED] text-sm"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={busy}
        className="px-5 py-2.5 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold disabled:opacity-60"
      >
        {busy ? '...' : t.profile?.saveBtn || 'Save Profile'}
      </button>
    </form>
  );
}
