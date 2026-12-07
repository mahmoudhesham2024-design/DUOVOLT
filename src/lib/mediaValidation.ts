export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024; // 2 MB (AUD-002)
export const PROGRESS_PHOTO_MAX_BYTES = 10 * 1024 * 1024; // 10 MB (AUD-002)
export const SIGNED_URL_TTL_SECONDS = 120; // 120s within 60-300s (AUD-002)

export type MediaValidationError = 'invalid_mime' | 'file_too_large';

export function validateImageUpload(
  file: Pick<File, 'type' | 'size'>,
  maxBytes: number
): { valid: true } | { valid: false; error: MediaValidationError } {
  const allowed: readonly string[] = ALLOWED_IMAGE_MIME_TYPES;
  if (!allowed.includes(file.type)) {
    return { valid: false, error: 'invalid_mime' };
  }
  if (file.size <= 0 || file.size > maxBytes) {
    return { valid: false, error: 'file_too_large' };
  }
  return { valid: true };
}

export function extensionForMime(mime: string): string {
  switch (mime) {
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    default:
      return 'jpg';
  }
}
