import { supabase } from '@/lib/supabase';
import {
  PROGRESS_PHOTO_MAX_BYTES,
  SIGNED_URL_TTL_SECONDS,
  extensionForMime,
  validateImageUpload,
} from '@/lib/mediaValidation';

export type PhotoCategory = 'front' | 'side' | 'back' | 'custom';

export interface ProgressPhotoItem {
  id: string;
  storage_path: string;
  category: PhotoCategory;
  custom_label: string | null;
  photo_date: string;
  linked_weight_kg: number | null;
  notes: string | null;
  signed_url: string | null;
}

function getClient() {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED');
  return supabase;
}

export async function fetchProgressPhotos(userId: string): Promise<ProgressPhotoItem[]> {
  const client = getClient();
  const { data, error } = await client
    .from('progress_photos')
    .select('id, storage_path, category, custom_label, photo_date, linked_weight_kg, notes')
    .eq('user_id', userId)
    .order('photo_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;

  const rows = (data ?? []) as Array<Omit<ProgressPhotoItem, 'signed_url'>>;
  if (rows.length === 0) return [];

  // Single batch createSignedUrls call instead of N+1 loop (AUD-022)
  const paths = rows.map((r) => r.storage_path);
  const { data: signedList } = await client.storage
    .from('progress-photos')
    .createSignedUrls(paths, SIGNED_URL_TTL_SECONDS);

  const urlMap = new Map<string, string>();
  for (const item of signedList ?? []) {
    if (item.path && item.signedUrl) {
      urlMap.set(item.path, item.signedUrl);
    }
  }

  return rows.map((row) => ({
    ...row,
    linked_weight_kg: row.linked_weight_kg !== null ? Number(row.linked_weight_kg) : null,
    signed_url: urlMap.get(row.storage_path) ?? null,
  }));
}

export async function uploadProgressPhoto(
  userId: string,
  file: File,
  metadata: {
    category: PhotoCategory;
    custom_label?: string;
    photo_date: string;
    linked_weight_kg?: number | null;
    notes?: string;
  }
): Promise<void> {
  // Enforce MIME allowlist (blocks SVG) & 10MB cap (AUD-002)
  const validation = validateImageUpload(file, PROGRESS_PHOTO_MAX_BYTES);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const client = getClient();
  const ext = extensionForMime(file.type);
  const storagePath = `${userId}/${metadata.photo_date}_${Date.now()}.${ext}`;

  const { error: uploadErr } = await client.storage
    .from('progress-photos')
    .upload(storagePath, file, {
      contentType: file.type,
      upsert: false,
    });
  if (uploadErr) throw uploadErr;

  const { error: dbErr } = await client.from('progress_photos').insert({
    user_id: userId,
    storage_path: storagePath,
    category: metadata.category,
    custom_label: metadata.category === 'custom' ? metadata.custom_label?.trim() || null : null,
    photo_date: metadata.photo_date,
    linked_weight_kg: metadata.linked_weight_kg ?? null,
    notes: metadata.notes?.trim() || null,
  });

  if (dbErr) {
    await client.storage.from('progress-photos').remove([storagePath]);
    throw dbErr;
  }
}

export async function deleteProgressPhoto(photo: ProgressPhotoItem): Promise<void> {
  const client = getClient();
  const { error: storageErr } = await client.storage
    .from('progress-photos')
    .remove([photo.storage_path]);
  if (storageErr) throw storageErr;

  const { error: dbErr } = await client.from('progress_photos').delete().eq('id', photo.id);
  if (dbErr) throw dbErr;
}

export async function downloadProgressPhoto(photo: ProgressPhotoItem): Promise<void> {
  const client = getClient();
  const { data, error } = await client.storage
    .from('progress-photos')
    .download(photo.storage_path);
  if (error || !data) throw error ?? new Error('Download failed');

  // Derive extension from storage_path or MIME type instead of hardcoding .jpg (AUD-022)
  const pathExtMatch = photo.storage_path.match(/\.([a-zA-Z0-9]+)$/);
  const ext = pathExtMatch ? pathExtMatch[1].toLowerCase() : extensionForMime(data.type);

  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = `duovolt_${photo.category}_${photo.photo_date}.${ext}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
