import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bot,
  CheckCircle2,
  MessageSquarePlus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';
import { useI18n } from '@/app/providers/I18nProvider';
import {
  AI_RATE_LIMITS,
  ALLOWED_AI_DATA_SCOPES,
  validatePromptLength,
  type AiDataScope,
} from '@/lib/aiCoachGuard';
import {
  deleteAiConversation,
  fetchAiConsent,
  fetchAiConversations,
  fetchAiMessages,
  resolveProposedAiAction,
  saveAiConsent,
  sendAiCoachMessage,
  type AiConsentRecord,
  type AiConversation,
  type AiMessage,
} from '@/services/aiCoachService';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';

export const AiCoachPage: React.FC = () => {
  const { t, language } = useI18n();
  const { user } = useAuth();

  const [consent, setConsent] = useState<AiConsentRecord | null>(null);
  const [selectedScopes, setSelectedScopes] = useState<AiDataScope[]>([
    'workouts',
    'body_progress',
    'nutrition',
    'goals',
  ]);
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [prompt, setPrompt] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!user) return;
    setError(null);
    try {
      const [c, convs] = await Promise.all([
        fetchAiConsent(user.id),
        fetchAiConversations(user.id),
      ]);
      setConsent(c);
      if (c.allowed_data_scopes.length > 0) {
        setSelectedScopes(c.allowed_data_scopes);
      }
      setConversations(convs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load AI Coach');
    }
  }, [user]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    fetchAiMessages(activeConvId)
      .then(setMessages)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load messages'));
  }, [activeConvId]);

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={<Bot className="h-6 w-6" />}
          title={t('nav.aiCoach')}
          description={t('aiCoach.signInRequired')}
          action={
            <Link to="/auth/login">
              <Button variant="primary">{t('nav.signIn')}</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const toggleScope = (scope: AiDataScope) => {
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleEnableConsent = async () => {
    setError(null);
    try {
      await saveAiConsent(user.id, true, selectedScopes);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save consent');
    }
  };

  const handleDisableAi = async () => {
    setError(null);
    try {
      await saveAiConsent(user.id, false, selectedScopes);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke consent');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const check = validatePromptLength(prompt);
    if (!check.valid) {
      setError(
        check.reason === 'too_long' ? t('aiCoach.promptTooLong') : t('aiCoach.promptEmpty')
      );
      return;
    }

    setSending(true);
    try {
      const res = await sendAiCoachMessage({
        conversation_id: activeConvId ?? undefined,
        message: prompt.trim(),
        language,
      });
      setPrompt('');
      setActiveConvId(res.conversation_id);
      const [updatedConvs, updatedMsgs] = await Promise.all([
        fetchAiConversations(user.id),
        fetchAiMessages(res.conversation_id),
      ]);
      setConversations(updatedConvs);
      setMessages(updatedMsgs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI Coach failed');
    } finally {
      setSending(false);
    }
  };

  const handleDeleteConversation = async (convId: string) => {
    if (!window.confirm(t('aiCoach.confirmDeleteConv'))) return;
    setError(null);
    try {
      await deleteAiConversation(convId);
      if (activeConvId === convId) {
        setActiveConvId(null);
        setMessages([]);
      }
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleResolveProposal = async (msg: AiMessage, decision: 'approved' | 'rejected') => {
    if (!msg.proposed_action_json) return;
    setError(null);
    try {
      await resolveProposedAiAction(user.id, msg.id, decision, msg.proposed_action_json);
      if (activeConvId) {
        const updated = await fetchAiMessages(activeConvId);
        setMessages(updated);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action update failed');
    }
  };

  const quickPrompts = [
    t('aiCoach.quickWeeklyReport'),
    t('aiCoach.quickPlateau'),
    t('aiCoach.quickNutrition'),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            {t('nav.aiCoach')}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">{t('aiCoach.subtitle')}</p>
        </div>
        <Badge tone="accent">
          <ShieldCheck className="h-3.5 w-3.5" />
          {t('aiCoach.photosExcludedBadge')}
        </Badge>
      </div>

      {error ? (
        <div className="rounded-control border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      {/* Explicit Consent & Data Transparency Gate */}
      {!consent?.ai_chat_consent ? (
        <Card className="mx-auto max-w-2xl space-y-5 border-accent/40">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-ink">
                {t('aiCoach.consentTitle')}
              </h2>
              <p className="mt-1 text-sm text-ink-muted">{t('aiCoach.consentDescription')}</p>
            </div>
          </div>

          <div className="space-y-2 rounded-control border border-border bg-surface-elevated/60 p-4">
            <p className="text-xs font-semibold text-ink">{t('aiCoach.selectScopesLabel')}</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ALLOWED_AI_DATA_SCOPES.map((scope) => (
                <label
                  key={scope}
                  className="flex cursor-pointer items-center gap-2 rounded-control border border-border bg-surface px-3 py-2 text-xs text-ink"
                >
                  <input
                    type="checkbox"
                    checked={selectedScopes.includes(scope)}
                    onChange={() => toggleScope(scope)}
                    className="accent-accent"
                  />
                  <span>{t(`aiCoach.scopes.${scope}`)}</span>
                </label>
              ))}
            </div>
            <p className="pt-2 text-xs text-ink-muted">{t('aiCoach.photosNeverSentNote')}</p>
          </div>

          <p className="text-xs text-warning">{t('aiCoach.medicalDisclaimer')}</p>

          <Button variant="primary" onClick={() => void handleEnableConsent()}>
            <ShieldCheck className="h-4 w-4" />
            {t('aiCoach.grantConsentAction')}
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Sidebar: Conversations & Privacy Controls */}
          <div className="space-y-4 lg:col-span-4">
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-ink">
                  {t('aiCoach.conversationsTitle')}
                </h2>
                <Button variant="secondary" size="sm" onClick={() => setActiveConvId(null)}>
                  <MessageSquarePlus className="h-4 w-4" />
                  {t('aiCoach.newChat')}
                </Button>
              </div>

              {conversations.length === 0 ? (
                <p className="text-xs text-ink-muted">{t('aiCoach.noConversations')}</p>
              ) : (
                <div className="space-y-1.5">
                  {conversations.map((c) => (
                    <div
                      key={c.id}
                      className={`flex items-center justify-between gap-2 rounded-control border px-3 py-2 ${
                        c.id === activeConvId
                          ? 'border-accent bg-accent/10'
                          : 'border-border bg-surface-elevated/50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveConvId(c.id)}
                        className="min-w-0 flex-1 truncate text-start text-xs font-medium text-ink"
                      >
                        {c.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteConversation(c.id)}
                        aria-label={t('aiCoach.deleteConv')}
                        className="text-ink-muted hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Privacy Transparency & Disable AI */}
            <Card className="space-y-3">
              <h3 className="font-display text-xs font-semibold text-ink">
                {t('aiCoach.activeScopesTitle')}
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {consent.allowed_data_scopes.map((s) => (
                  <Badge key={s} tone="accent">
                    {t(`aiCoach.scopes.${s}`)}
                  </Badge>
                ))}
              </div>
              <p className="text-[11px] text-ink-muted">{t('aiCoach.medicalDisclaimer')}</p>
              <Button variant="ghost" size="sm" className="w-full text-danger" onClick={() => void handleDisableAi()}>
                {t('aiCoach.disableAiAction')}
              </Button>
            </Card>
          </div>

          {/* Chat Pane */}
          <Card className="flex min-h-[520px] flex-col justify-between gap-4 lg:col-span-8">
            <div className="flex-1 space-y-3 overflow-y-auto">
              {messages.length === 0 ? (
                <div className="space-y-4 py-8 text-center">
                  <Bot className="mx-auto h-10 w-10 text-accent" />
                  <p className="text-sm text-ink-muted">{t('aiCoach.emptyChatHint')}</p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {quickPrompts.map((qp) => (
                      <Button
                        key={qp}
                        variant="secondary"
                        size="sm"
                        onClick={() => setPrompt(qp)}
                      >
                        {qp}
                      </Button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-card border p-3.5 text-sm ${
                      m.role === 'user'
                        ? 'ms-8 border-accent/30 bg-accent/10 text-ink'
                        : 'me-8 border-border bg-surface-elevated text-ink'
                    }`}
                  >
                    <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                    {m.role === 'assistant' && m.context_summary?.scopes_used ? (
                      <p className="mt-2 font-mono text-[10px] text-ink-muted">
                        {t('aiCoach.dataUsedPrefix')}:{' '}
                        {m.context_summary.scopes_used.join(', ') || 'none'}
                      </p>
                    ) : null}

                    {/* Explicit Proposal Preview & Confirmation Gate */}
                    {m.proposed_action_json && m.action_status === 'pending' ? (
                      <div className="mt-3 space-y-2 rounded-control border border-warning/40 bg-warning/10 p-3">
                        <p className="text-xs font-semibold text-warning">
                          {t('aiCoach.proposalPreviewTitle')}
                        </p>
                        <p className="text-xs text-ink">{m.proposed_action_json.summary}</p>
                        <div className="flex gap-2">
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => void handleResolveProposal(m, 'approved')}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {t('aiCoach.approveAction')}
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void handleResolveProposal(m, 'rejected')}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            {t('aiCoach.rejectAction')}
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSend} className="flex gap-2 border-t border-border pt-3">
              <input
                type="text"
                maxLength={AI_RATE_LIMITS.maxPromptChars}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={t('aiCoach.inputPlaceholder')}
                className="flex-1 rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
              />
              <Button type="submit" variant="primary" disabled={sending}>
                <Send className="h-4 w-4" />
                {sending ? t('auth.loading') : t('aiCoach.send')}
              </Button>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
};
