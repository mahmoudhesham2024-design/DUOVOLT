import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, Zap } from 'lucide-react';
import { useI18n } from '@/app/providers/I18nProvider';
import { useAuth } from '@/app/providers/AuthProvider';
import { sendPasswordRecovery } from '@/services/authService';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export const ForgotPasswordPage: React.FC = () => {
  const { t } = useI18n();
  const { isConfigured } = useAuth();

  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await sendPasswordRecovery(email);
      if (result.error) {
        setError(result.error);
      } else {
        setSent(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
      <div className="mb-6 flex items-center justify-center gap-2">
        <div className="flex h-10 w-10 items-center justify-center rounded-control bg-accent text-accent-contrast">
          <Zap className="h-5 w-5" />
        </div>
        <span className="font-display text-2xl font-bold text-ink">{t('brand.name')}</span>
      </div>

      <Card className="space-y-5">
        <div>
          <h1 className="font-display text-xl font-bold text-ink">{t('auth.forgotTitle')}</h1>
          <p className="mt-1 text-sm text-ink-muted">{t('auth.forgotSubtitle')}</p>
        </div>

        {error ? (
          <div className="rounded-control border border-danger/40 bg-danger/10 p-3 text-xs text-danger">
            {error}
          </div>
        ) : null}

        {sent ? (
          <div className="rounded-control border border-success/40 bg-success/10 p-3 text-xs text-success">
            {t('auth.resetEmailSent')}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="forgot-email" className="block text-xs font-medium text-ink">
                {t('auth.emailLabel')}
              </label>
              <input
                id="forgot-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              disabled={submitting || !isConfigured}
            >
              <Mail className="h-4 w-4" />
              {submitting ? t('auth.loading') : t('auth.sendResetAction')}
            </Button>
          </form>
        )}

        <p className="text-center text-xs text-ink-muted">
          <Link to="/auth/login" className="font-medium text-accent hover:underline">
            {t('auth.backToLogin')}
          </Link>
        </p>
      </Card>
    </div>
  );
};
