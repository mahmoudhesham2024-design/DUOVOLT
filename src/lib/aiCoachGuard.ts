export const ALLOWED_AI_DATA_SCOPES = [
  'workouts',
  'body_progress',
  'nutrition',
  'goals',
] as const;

export type AiDataScope = (typeof ALLOWED_AI_DATA_SCOPES)[number];

export const AI_RATE_LIMITS = {
  hourly: 20,
  daily: 100,
  maxPromptChars: 2000,
  maxOutputTokens: 1200,
} as const;

export function sanitizeAiScopes(scopes: readonly string[]): AiDataScope[] {
  const allowedSet = new Set<string>(ALLOWED_AI_DATA_SCOPES);
  const unique = new Set<AiDataScope>();
  for (const s of scopes) {
    if (allowedSet.has(s)) {
      unique.add(s as AiDataScope);
    }
  }
  return [...unique];
}

export function validatePromptLength(prompt: string): { valid: boolean; reason?: 'empty' | 'too_long' } {
  const trimmed = prompt.trim();
  if (!trimmed) return { valid: false, reason: 'empty' };
  if (trimmed.length > AI_RATE_LIMITS.maxPromptChars) return { valid: false, reason: 'too_long' };
  return { valid: true };
}

export function neutralizePromptDelimiters(input: string): string {
  return input
    .replace(/<\/?user_fitness_data>/gi, '[filtered_tag]')
    .replace(/<\/?user_message>/gi, '[filtered_tag]');
}

export function buildDelimitedUserPayload(
  contextData: Record<string, unknown>,
  userMessage: string
): string {
  return [
    '<user_fitness_data>',
    neutralizePromptDelimiters(JSON.stringify(contextData)),
    '</user_fitness_data>',
    '<user_message>',
    neutralizePromptDelimiters(userMessage),
    '</user_message>',
  ].join('\n');
}
