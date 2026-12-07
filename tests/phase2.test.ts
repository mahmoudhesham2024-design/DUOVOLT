import { describe, expect, it } from 'vitest';
import {
  AVATAR_MAX_BYTES,
  PROGRESS_PHOTO_MAX_BYTES,
  SIGNED_URL_TTL_SECONDS,
  validateImageUpload,
} from '../src/lib/mediaValidation';

describe('Phase 2 — Media Validation & Security Policies (AUD-002)', () => {
  it('accepts allowed image MIME types within size limit', () => {
    expect(validateImageUpload({ type: 'image/jpeg', size: 1024 }, AVATAR_MAX_BYTES)).toEqual({
      valid: true,
    });
    expect(validateImageUpload({ type: 'image/png', size: 1024 }, AVATAR_MAX_BYTES)).toEqual({
      valid: true,
    });
    expect(
      validateImageUpload({ type: 'image/webp', size: 5_000_000 }, PROGRESS_PHOTO_MAX_BYTES)
    ).toEqual({ valid: true });
  });

  it('strictly blocks SVG uploads to prevent stored XSS', () => {
    expect(validateImageUpload({ type: 'image/svg+xml', size: 512 }, AVATAR_MAX_BYTES)).toEqual({
      valid: false,
      error: 'invalid_mime',
    });
  });

  it('rejects oversized uploads', () => {
    expect(
      validateImageUpload({ type: 'image/jpeg', size: AVATAR_MAX_BYTES + 1 }, AVATAR_MAX_BYTES)
    ).toEqual({
      valid: false,
      error: 'file_too_large',
    });
  });

  it('enforces short-lived signed URL TTL within 60-300s window', () => {
    expect(SIGNED_URL_TTL_SECONDS).toBeGreaterThanOrEqual(60);
    expect(SIGNED_URL_TTL_SECONDS).toBeLessThanOrEqual(300);
  });
});
