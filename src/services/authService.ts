import { supabase } from '@/lib/supabase';

export interface AuthResult {
  error: string | null;
}

function getClient() {
  if (!supabase) {
    throw new Error('SUPABASE_NOT_CONFIGURED');
  }
  return supabase;
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName: string
): Promise<AuthResult> {
  const client = getClient();
  const redirectTo = `${window.location.origin}${window.location.pathname}#/auth/login`;
  const { error } = await client.auth.signUp({
    email: email.trim(),
    password,
    options: {
      emailRedirectTo: redirectTo,
      data: { display_name: displayName.trim() },
    },
  });
  return { error: error ? error.message : null };
}

export async function signInWithEmail(email: string, password: string): Promise<AuthResult> {
  const client = getClient();
  const { error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  return { error: error ? error.message : null };
}

export async function signOutUser(): Promise<AuthResult> {
  const client = getClient();
  const { error } = await client.auth.signOut();
  return { error: error ? error.message : null };
}

export async function sendPasswordRecovery(email: string): Promise<AuthResult> {
  const client = getClient();
  const redirectTo = `${window.location.origin}${window.location.pathname}#/auth/reset-password`;
  const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
    redirectTo,
  });
  return { error: error ? error.message : null };
}

export async function updateUserPassword(newPassword: string): Promise<AuthResult> {
  const client = getClient();
  const { error } = await client.auth.updateUser({ password: newPassword });
  return { error: error ? error.message : null };
}

export async function deleteCurrentAccount(): Promise<AuthResult> {
  const client = getClient();
  const { error } = await client.functions.invoke('delete-account', {
    body: { confirm_deletion: true },
  });
  if (error) {
    return { error: error.message };
  }
  await client.auth.signOut();
  return { error: null };
}
