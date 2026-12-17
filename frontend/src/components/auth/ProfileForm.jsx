import React, { useEffect, useRef, useState } from 'react';
import { Camera, UserRound } from 'lucide-react';
import { apiBlobRequest } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';

const inputClass =
  'w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/60 text-sm focus:bg-white focus:outline-none focus:ring-4 focus:ring-teal-700/10 focus:border-teal-700';

export function ProfileForm({ onSaved }) {
  const { user, updateProfile, updateProfilePhoto, removeProfilePhoto } = useAuth();
  const { t, lang } = useI18n();
  const photoInput = useRef(null);
  const [form, setForm] = useState({
    full_name: user?.full_name || '',
    phone_number: user?.phone_number || '',
    gender: user?.gender || '',
    district: user?.district || '',
    preferred_language: user?.preferred_language || 'en',
    worker_type: user?.worker_type || 'worker',
  });
  const [photoUrl, setPhotoUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let localUrl;
    if (user?.has_profile_photo) {
      apiBlobRequest('/auth/me/profile-photo')
        .then((blob) => {
          if (!active) return;
          localUrl = URL.createObjectURL(blob);
          setPhotoUrl(localUrl);
        })
        .catch(() => {
          if (active) setPhotoUrl(user?.avatar_url || '');
        });
    } else {
      setPhotoUrl(user?.avatar_url || '');
    }
    return () => {
      active = false;
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [user?.id, user?.has_profile_photo, user?.avatar_url]);

  const updateField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
  };

  const handlePhotoChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setPhotoBusy(true);
    try {
      await updateProfilePhoto(file);
    } catch (err) {
      setError(err.message || t.profile?.photoUploadError || 'Could not upload the profile photo.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRemovePhoto = async () => {
    setError('');
    setPhotoBusy(true);
    try {
      await removeProfilePhoto();
    } catch (err) {
      setError(err.message || t.profile?.photoRemoveError || 'Could not remove the profile photo.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await updateProfile(form);
      onSaved?.();
    } catch (err) {
      setError(err.message || t.profile?.saveError || 'Could not save your profile.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7 space-y-6 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-bold text-[#10263A] text-lg">{t.profile?.title || 'My Profile & Account Settings'}</h2>
          <p className="mt-1 text-sm text-slate-500">{t.profile?.providerBadge || 'Sign-in Method'}: {user?.auth_provider || 'email'}</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="w-16 h-16 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 flex items-center justify-center">
            {photoUrl ? (
              <img src={photoUrl} alt="" className="w-full h-full object-cover" />
            ) : (
              <UserRound className="w-7 h-7 text-slate-400" />
            )}
          </div>
          <div className="space-y-1">
            <input
              ref={photoInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={handlePhotoChange}
            />
            <button
              type="button"
              disabled={photoBusy}
              onClick={() => photoInput.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-60"
            >
              <Camera className="w-4 h-4" />
              {photoBusy ? '…' : t.profile?.uploadPhoto || 'Upload photo'}
            </button>
            {(user?.has_profile_photo || user?.avatar_url) && (
              <button
                type="button"
                disabled={photoBusy}
                onClick={handleRemovePhoto}
                className="block text-left px-1 text-xs font-medium text-slate-500 hover:text-red-600 disabled:opacity-60"
              >
                {t.profile?.removePhoto || 'Remove photo'}
              </button>
            )}
          </div>
        </div>
      </div>

      <p className="text-xs text-slate-500">{t.profile?.photoHint || 'JPG, PNG, or WEBP up to 5 MB'}</p>
      {error && <div role="alert" className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">{t.profile?.fullName || 'Full Name'}</label>
          <input required minLength={2} autoComplete="name" value={form.full_name} onChange={updateField('full_name')} className={inputClass} />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">{t.profile?.email || 'Email Address'}</label>
          <input disabled value={user?.email || ''} className={`${inputClass} cursor-not-allowed text-slate-500`} />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">{t.profile?.phone || 'Phone Number'}</label>
          <input type="tel" autoComplete="tel" placeholder="+977 98…" value={form.phone_number} onChange={updateField('phone_number')} className={inputClass} />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">{t.profile?.district || 'District / Address (Optional)'}</label>
          <input value={form.district} onChange={updateField('district')} className={inputClass} />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">{t.profile?.gender || 'Gender (Optional)'}</label>
          <select value={form.gender} onChange={updateField('gender')} className={inputClass}>
            <option value="">—</option>
            <option value="female">{lang === 'ne' ? 'महिला' : 'Female'}</option>
            <option value="male">{lang === 'ne' ? 'पुरुष' : 'Male'}</option>
            <option value="other">{lang === 'ne' ? 'अन्य' : 'Other'}</option>
            <option value="prefer_not_to_say">{lang === 'ne' ? 'खुलाउन चाहन्नँ' : 'Prefer not to say'}</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">{t.profile?.workerType || 'Account Role'}</label>
          <select value={form.worker_type} onChange={updateField('worker_type')} className={inputClass}>
            <option value="worker">{t.profile?.workerTypes?.worker || 'Migrant Worker'}</option>
            <option value="family">{t.profile?.workerTypes?.family || 'Family Member'}</option>
            <option value="other">{t.profile?.workerTypes?.other || 'Other'}</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">{t.profile?.preferredLanguage || 'Preferred Language'}</label>
          <select value={form.preferred_language} onChange={updateField('preferred_language')} className={inputClass}>
            <option value="en">English</option>
            <option value="ne">नेपाली (Nepali)</option>
          </select>
        </div>
      </div>

      <div className="flex justify-end border-t border-slate-100 pt-4">
        <button type="submit" disabled={busy} className="btn-interactive rounded-xl bg-[#087F83] px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-teal-900/15 disabled:opacity-60">
          {busy ? '…' : t.profile?.saveBtn || 'Save Profile'}
        </button>
      </div>
    </form>
  );
}
