import { supabase } from '@/lib/supabase';
import { sanitizeAiScopes, type AiDataScope } from '@/lib/aiCoachGuard';
import type { Language } from '@/types/app';

export interface AiConsentRecord {
  ai_chat_consent: boolean;
  allowed_data_scopes: AiDataScope[];
  photo_analysis_consent: boolean;
  consented_at: string | null;
  revoked_at: string | null;
}

export interface AiConversation {
  id: string;
  title: string;
  language: Language;
  updated_at: string;
}

export interface ProposedAiAction {
  type: 'update_nutrition_targets';
  summary: string;
  payload: {
    calorie_target?: number;
    protein_target_g?: number;
    carbs_target_g?: number;
    fat_target_g?: number;
  };
}

export interface AiMessage {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  context_summary: { scopes_used?: string[]; progress_photos_shared?: boolean } | null;
  proposed_action_json: ProposedAiAction | null;
  action_status: 'none' | 'pending' | 'approved' | 'rejected';
  created_at: string;
}

function getClient() {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED');
  return supabase;
}

export async function fetchAiConsent(userId: string): Promise<AiConsentRecord> {
  const client = getClient();
  const { data, error } = await client
    .from('ai_consents')
    .select('ai_chat_consent, allowed_data_scopes, photo_analysis_consent, consented_at, revoked_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw error;
  return {
    ai_chat_consent: Boolean(data?.ai_chat_consent),
    allowed_data_scopes: sanitizeAiScopes(
      Array.isArray(data?.allowed_data_scopes) ? (data.allowed_data_scopes as string[]) : []
    ),
    photo_analysis_consent: false,
    consented_at: (data?.consented_at as string | null) ?? null,
    revoked_at: (data?.revoked_at as string | null) ?? null,
  };
}

export async function saveAiConsent(
  userId: string,
  enabled: boolean,
  scopes: AiDataScope[]
): Promise<void> {
  const client = getClient();
  const cleanScopes = sanitizeAiScopes(scopes);
  const now = new Date().toISOString();

  const { error } = await client.from('ai_consents').upsert(
    {
      user_id: userId,
      ai_chat_consent: enabled,
      allowed_data_scopes: cleanScopes,
      photo_analysis_consent: false,
      consented_at: enabled ? now : null,
      revoked_at: enabled ? null : now,
    },
    { onConflict: 'user_id' }
  );
  if (error) throw error;

  await client
    .from('user_preferences')
    .upsert({ user_id: userId, ai_enabled: enabled }, { onConflict: 'user_id' });
}

export async function fetchAiConversations(userId: string): Promise<AiConversation[]> {
  const client = getClient();
  const { data, error } = await client
    .from('ai_conversations')
    .select('id, title, language, updated_at')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as AiConversation[];
}

export async function fetchAiMessages(conversationId: string): Promise<AiMessage[]> {
  const client = getClient();
  const { data, error } = await client
    .from('ai_messages')
    .select('id, conversation_id, role, content, context_summary, proposed_action_json, action_status, created_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as AiMessage[];
}

export async function deleteAiConversation(conversationId: string): Promise<void> {
  const client = getClient();
  const { error } = await client.from('ai_conversations').delete().eq('id', conversationId);
  if (error) throw error;
}

export async function sendAiCoachMessage(payload: {
  conversation_id?: string;
  message: string;
  language: Language;
}): Promise<{ conversation_id: string; message: AiMessage }> {
  const client = getClient();
  const { data, error } = await client.functions.invoke('ai-coach', {
    body: payload,
  });
  if (error) {
    throw new Error(error.message);
  }
  if (!data || !data.conversation_id) {
    throw new Error((data as { error?: string })?.error ?? 'AI Coach request failed');
  }
  return data as { conversation_id: string; message: AiMessage };
}

export async function resolveProposedAiAction(
  userId: string,
  messageId: string,
  decision: 'approved' | 'rejected',
  action: ProposedAiAction
): Promise<void> {
  const client = getClient();
  if (decision === 'approved' && action.type === 'update_nutrition_targets') {
    const { error: updErr } = await client
      .from('nutrition_profiles')
      .upsert(
        {
          user_id: userId,
          ...action.payload,
          is_manual_override: true,
        },
        { onConflict: 'user_id' }
      );
    if (updErr) throw updErr;
  }

  const { error } = await client
    .from('ai_messages')
    .update({ action_status: decision })
    .eq('id', messageId)
    .eq('user_id', userId);
  if (error) throw error;
}
