import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, Download, ShieldCheck, SlidersHorizontal, Trash2, Upload } from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';
import { useI18n } from '@/app/providers/I18nProvider';
import { ALLOWED_IMAGE_MIME_TYPES } from '@/lib/mediaValidation';
import { getLocalDateString } from '@/lib/workoutCalculations';
import {
  deleteProgressPhoto,
  downloadProgressPhoto,
  fetchProgressPhotos,
  uploadProgressPhoto,
  type PhotoCategory,
  type ProgressPhotoItem,
} from '@/services/progressPhotoService';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';

export const ProgressPhotosPage: React.FC = () => {
  const { t } = useI18n();
  const { user } = useAuth();

  const [photos, setPhotos] = useState<ProgressPhotoItem[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<'all' | PhotoCategory>('all');
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  // Upload form
  const [category, setCategory] = useState<PhotoCategory>('front');
  const [customLabel, setCustomLabel] = useState('');
  const [photoDate, setPhotoDate] = useState(getLocalDateString());
  const [linkedWeight, setLinkedWeight] = useState('');
  const [notes, setNotes] = useState('');

  // Before / After Comparison Slider
  const [beforeId, setBeforeId] = useState('');
  const [afterId, setAfterId] = useState('');
  const [sliderPos, setSliderPos] = useState(50);

  const loadPhotos = useCallback(async () => {
    if (!user) return;
    setError(null);
    try {
      const list = await fetchProgressPhotos(user.id);
      setPhotos(list);
      if (list.length >= 2) {
        setBeforeId((prev) =>
          prev && list.some((p) => p.id === prev) ? prev : list[list.length - 1].id
        );
        setAfterId((prev) =>
          prev && list.some((p) => p.id === prev) ? prev : list[0].id
        );
      } else {
        setBeforeId('');
        setAfterId('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load progress photos');
    }
  }, [user]);

  useEffect(() => {
    void loadPhotos();
  }, [loadPhotos]);

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={<Camera className="h-6 w-6" />}
          title={t('nav.progressPhotos')}
          description={t('photos.signInRequired')}
          action={
            <Link to="/auth/login">
              <Button variant="primary">{t('nav.signIn')}</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const weightNum = linkedWeight.trim() ? Number(linkedWeight) : null;
      await uploadProgressPhoto(user.id, file, {
        category,
        custom_label: customLabel,
        photo_date: photoDate,
        linked_weight_kg: weightNum && weightNum > 0 ? weightNum : null,
        notes,
      });
      setNotes('');
      setCustomLabel('');
      await loadPhotos();
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'invalid_mime') setError(t('profile.invalidMime'));
      else if (code === 'file_too_large') setError(t('photos.fileTooLarge'));
      else setError(code || 'Upload failed');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDelete = async (photo: ProgressPhotoItem) => {
    if (!window.confirm(t('photos.confirmDelete'))) return;
    setError(null);
    try {
      await deleteProgressPhoto(photo);
      await loadPhotos();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const visiblePhotos =
    categoryFilter === 'all' ? photos : photos.filter((p) => p.category === categoryFilter);
  const beforePhoto = photos.find((p) => p.id === beforeId) ?? null;
  const afterPhoto = photos.find((p) => p.id === afterId) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            {t('nav.progressPhotos')}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">{t('photos.subtitle')}</p>
        </div>
        <Badge tone="accent" className="py-1.5">
          <ShieldCheck className="h-3.5 w-3.5" />
          {t('photos.privacyBadge')}
        </Badge>
      </div>

      {error ? (
        <div className="rounded-control border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      {/* Upload Card */}
      <Card className="space-y-4">
        <h2 className="font-display text-base font-semibold text-ink">
          {t('photos.uploadTitle')}
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as PhotoCategory)}
            className="rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink"
          >
            <option value="front">{t('photos.catFront')}</option>
            <option value="side">{t('photos.catSide')}</option>
            <option value="back">{t('photos.catBack')}</option>
            <option value="custom">{t('photos.catCustom')}</option>
          </select>

          {category === 'custom' ? (
            <input
              type="text"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder={t('photos.customLabelPlaceholder')}
              className="rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink"
            />
          ) : null}

          <input
            type="date"
            value={photoDate}
            onChange={(e) => setPhotoDate(e.target.value)}
            className="rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink"
          />

          <input
            type="number"
            step="0.1"
            min={20}
            value={linkedWeight}
            onChange={(e) => setLinkedWeight(e.target.value)}
            placeholder={t('photos.linkedWeightPlaceholder')}
            className="rounded-control border border-border bg-surface-elevated px-3 py-2 font-mono text-sm text-ink"
          />

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('bodyProgress.notesPlaceholder')}
            className="rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink"
          />
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-control bg-accent px-4 py-2 text-sm font-medium text-accent-contrast hover:bg-accent-strong">
          <Upload className="h-4 w-4" />
          <span>{uploading ? t('auth.loading') : t('photos.chooseFileAction')}</span>
          <input
            type="file"
            accept={ALLOWED_IMAGE_MIME_TYPES.join(',')}
            disabled={uploading}
            onChange={handleFileUpload}
            className="sr-only"
          />
        </label>
      </Card>

      {/* Before / After Comparison Slider */}
      {photos.length >= 2 && beforePhoto?.signed_url && afterPhoto?.signed_url ? (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
              <SlidersHorizontal className="h-4 w-4 text-accent" />
              {t('photos.compareTitle')}
            </h2>
            <div className="flex flex-wrap gap-2">
              <select
                value={beforeId}
                onChange={(e) => setBeforeId(e.target.value)}
                className="rounded-control border border-border bg-surface-elevated px-2 py-1 text-xs text-ink"
              >
                {photos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {t('photos.beforeLabel')}: {p.photo_date} ({p.category})
                  </option>
                ))}
              </select>
              <select
                value={afterId}
                onChange={(e) => setAfterId(e.target.value)}
                className="rounded-control border border-border bg-surface-elevated px-2 py-1 text-xs text-ink"
              >
                {photos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {t('photos.afterLabel')}: {p.photo_date} ({p.category})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="relative mx-auto aspect-[3/4] max-w-md overflow-hidden rounded-card border border-border bg-surface-elevated">
            <img
              src={afterPhoto.signed_url}
              alt={afterPhoto.photo_date}
              className="h-full w-full object-cover"
            />
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
            >
              <img
                src={beforePhoto.signed_url}
                alt={beforePhoto.photo_date}
                className="h-full w-full object-cover"
              />
            </div>
            <div
              className="pointer-events-none absolute inset-y-0 w-0.5 bg-accent"
              style={{ left: `${sliderPos}%` }}
            />
          </div>

          <div className="mx-auto flex max-w-md items-center gap-3">
            <span className="font-mono text-xs text-ink-muted">{beforePhoto.photo_date}</span>
            <input
              type="range"
              min={0}
              max={100}
              value={sliderPos}
              onChange={(e) => setSliderPos(Number(e.target.value))}
              aria-label={t('photos.compareTitle')}
              className="flex-1 accent-accent"
            />
            <span className="font-mono text-xs text-ink-muted">{afterPhoto.photo_date}</span>
          </div>
        </Card>
      ) : null}

      {/* Timeline Grid */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-ink">
            {t('photos.timelineTitle')}
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'front', 'side', 'back', 'custom'] as const).map((cat) => (
              <Button
                key={cat}
                variant={categoryFilter === cat ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setCategoryFilter(cat)}
              >
                {cat === 'all' ? t('analytics.rangeAll') : t(`photos.cat${cat[0].toUpperCase()}${cat.slice(1)}`)}
              </Button>
            ))}
          </div>
        </div>

        {visiblePhotos.length === 0 ? (
          <p className="py-8 text-center text-sm text-ink-muted">{t('photos.emptyTimeline')}</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visiblePhotos.map((photo) => (
              <div
                key={photo.id}
                className="overflow-hidden rounded-card border border-border bg-surface-elevated/60"
              >
                <div className="aspect-[3/4] w-full bg-surface">
                  {photo.signed_url ? (
                    <img
                      src={photo.signed_url}
                      alt={photo.photo_date}
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                </div>
                <div className="space-y-2 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-ink">
                      {photo.photo_date}
                    </span>
                    <Badge tone="accent">
                      {photo.custom_label || photo.category}
                    </Badge>
                  </div>
                  {photo.linked_weight_kg ? (
                    <p className="font-mono text-xs text-ink-muted">
                      {photo.linked_weight_kg} {t('dashboard.kgUnit')}
                    </p>
                  ) : null}
                  {photo.notes ? <p className="text-xs text-ink-muted">{photo.notes}</p> : null}
                  <div className="flex gap-2 pt-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="flex-1"
                      onClick={() => void downloadProgressPhoto(photo)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      {t('photos.download')}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => void handleDelete(photo)}>
                      <Trash2 className="h-3.5 w-3.5 text-danger" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
