import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Camera, Save, Trash2, User } from 'lucide-react';
import { useI18n } from '@/app/providers/I18nProvider';
import { useAuth } from '@/app/providers/AuthProvider';
import {
  getAvatarSignedUrl,
  updateDisplayName,
  uploadPrivateAvatar,
} from '@/services/profileService';
import { deleteCurrentAccount } from '@/services/authService';
import { ALLOWED_IMAGE_MIME_TYPES } from '@/lib/mediaValidation';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';

export const ProfilePage: React.FC = () => {
  const { t } = useI18n();
  const { user, profile, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setDisplayName(profile?.display_name ?? '');
    if (profile?.avatar_path) {
      void getAvatarSignedUrl(profile.avatar_path).then(setAvatarUrl);
    } else {
      setAvatarUrl(null);
    }
  }, [profile]);

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={<User className="h-6 w-6" />}
          title={t('profile.title')}
          description={t('profile.signInRequired')}
          action={
            <Link to="/auth/login">
              <Button variant="primary">{t('nav.signIn')}</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setSaving(true);
    try {
      await updateDisplayName(user.id, displayName);
      await refreshProfile();
      setStatusMessage(t('profile.displayNameSaved'));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await uploadPrivateAvatar(user.id, file, profile?.avatar_path);
      await refreshProfile();
      setStatusMessage(t('profile.avatarSaved'));
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'invalid_mime') {
        setErrorMessage(t('profile.invalidMime'));
      } else if (code === 'file_too_large') {
        setErrorMessage(t('profile.fileTooLarge'));
      } else {
        setErrorMessage(code || 'Upload failed');
      }
    } finally {
      e.target.value = '';
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== t('profile.deleteConfirmWord')) return;
    setErrorMessage(null);
    setDeleting(true);
    try {
      const result = await deleteCurrentAccount();
      if (result.error) {
        setErrorMessage(result.error);
      } else {
        navigate('/auth/login');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Account deletion failed');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
          {t('profile.title')}
        </h1>
        <p className="mt-1 text-sm text-ink-muted">{t('profile.subtitle')}</p>
      </header>

      {statusMessage ? (
        <div className="rounded-control border border-success/40 bg-success/10 p-3 text-sm text-success">
          {statusMessage}
        </div>
      ) : null}

      {errorMessage ? (
        <div className="rounded-control border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {errorMessage}
        </div>
      ) : null}

      <Card className="space-y-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-border bg-surface-elevated text-ink-muted">
            {avatarUrl ? (
              <img src={avatarUrl} alt={displayName} className="h-full w-full object-cover" />
            ) : (
              <User className="h-7 w-7" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-base font-semibold text-ink">
              {t('profile.avatarTitle')}
            </h2>
            <p className="text-xs text-ink-muted">{t('profile.avatarHint')}</p>
          </div>
          <label className="cursor-pointer">
            <input
              type="file"
              accept={ALLOWED_IMAGE_MIME_TYPES.join(',')}
              onChange={handleAvatarChange}
              className="sr-only"
            />
            <span className="inline-flex items-center gap-2 rounded-control border border-border bg-surface-elevated px-3 py-2 text-xs font-medium text-ink hover:bg-surface">
              <Camera className="h-4 w-4" />
              {t('profile.uploadAvatar')}
            </span>
          </label>
        </div>

        <form onSubmit={handleSaveName} className="space-y-4 border-t border-border pt-4">
          <div className="space-y-1.5">
            <label htmlFor="profile-name" className="block text-xs font-medium text-ink">
              {t('auth.displayNameLabel')}
            </label>
            <input
              id="profile-name"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
            />
          </div>

          <Button type="submit" variant="primary" disabled={saving}>
            <Save className="h-4 w-4" />
            {saving ? t('auth.loading') : t('profile.saveChanges')}
          </Button>
        </form>
      </Card>

      <Card className="space-y-4 border-danger/40">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
          <div>
            <h2 className="font-display text-base font-semibold text-danger">
              {t('profile.dangerZoneTitle')} — {t('profile.deleteAccountTitle')}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              {t('profile.deleteAccountDescription')}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="text"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            placeholder={t('profile.deleteConfirmPlaceholder')}
            className="flex-1 rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink focus:border-danger focus:outline-none"
          />
          <Button
            variant="danger"
            disabled={deleteConfirmText !== t('profile.deleteConfirmWord') || deleting}
            onClick={handleDeleteAccount}
          >
            <Trash2 className="h-4 w-4" />
            {deleting ? t('auth.loading') : t('profile.deleteAccountAction')}
          </Button>
        </div>
      </Card>
    </div>
  );
};
