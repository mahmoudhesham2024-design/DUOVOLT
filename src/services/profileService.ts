import { supabase } from '@/lib/supabase';
import {
  AVATAR_MAX_BYTES,
  SIGNED_URL_TTL_SECONDS,
  extensionForMime,
  validateImageUpload,
} from '@/lib/mediaValidation';

export interface UserProfile {
  id: string;
  display_name: string;
  avatar_path: string | null;
  onboarding_completed: boolean;
}

export interface ProvisionTemplateResult {
  split_id: string;
  already_provisioned: boolean;
}

function getClient() {
  if (!supabase) {
    throw new Error('SUPABASE_NOT_CONFIGURED');
  }
  return supabase;
}

export async function fetchUserProfile(userId: string): Promise<UserProfile | null> {
  const client = getClient();
  const { data, error } = await client
    .from('profiles')
    .select('id, display_name, avatar_path, onboarding_completed')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw error;
  }
  return data;
}

export async function updateDisplayName(userId: string, displayName: string): Promise<void> {
  const client = getClient();
  const { error } = await client
    .from('profiles')
    .update({ display_name: displayName.trim() })
    .eq('id', userId);
  if (error) {
    throw error;
  }
}

export async function uploadPrivateAvatar(
  userId: string,
  file: File,
  previousAvatarPath?: string | null
): Promise<string> {
  const validation = validateImageUpload(file, AVATAR_MAX_BYTES);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const client = getClient();
  const ext = extensionForMime(file.type);
  const path = `${userId}/avatar_${Date.now()}.${ext}`;

  const { error: uploadError } = await client.storage
    .from('avatars')
    .upload(path, file, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    throw uploadError;
  }

  const { error: updateError } = await client
    .from('profiles')
    .update({ avatar_path: path })
    .eq('id', userId);

  if (updateError) {
    // Clean up newly uploaded orphan if DB update failed
    await client.storage.from('avatars').remove([path]);
    throw updateError;
  }

  // Remove previous avatar object to prevent orphaned files (AUD-016)
  if (previousAvatarPath && previousAvatarPath !== path) {
    await client.storage.from('avatars').remove([previousAvatarPath]);
  }

  return path;
}

export async function getAvatarSignedUrl(avatarPath: string): Promise<string | null> {
  const client = getClient();
  const { data, error } = await client.storage
    .from('avatars')
    .createSignedUrl(avatarPath, SIGNED_URL_TTL_SECONDS);

  if (error || !data) {
    return null;
  }
  return data.signedUrl;
}

export async function provisionInitialTemplate(): Promise<ProvisionTemplateResult> {
  const client = getClient();
  const { data, error } = await client.rpc('provision_initial_duovolt_template');
  if (error) {
    throw error;
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || !row.split_id) {
    throw new Error('TEMPLATE_PROVISION_FAILED');
  }
  return row as ProvisionTemplateResult;
}
