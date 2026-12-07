import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { UserPlus, Zap } from 'lucide-react';
import { useI18n } from '@/app/providers/I18nProvider';
import { useAuth } from '@/app/providers/AuthProvider';
import { signUpWithEmail } from '@/services/authService';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export const RegisterPage: React.FC = () => {
  const { t } = useI18n();
  const { isConfigured } = useAuth();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError(t('auth.passwordTooShort'));
      return;
    }
    if (password !== confirmPassword) {
      setError(t('auth.passwordMismatch'));
      return;
    }

    setSubmitting(true);
    try {
      const result = await signUpWithEmail(email, password, displayName);
      if (result.error) {
        setError(result.error);
      } else {
        setSuccess(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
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
        <span className="font-display text-2xl font-bold tracking-wide text-ink">
          {t('brand.name')}
        </span>
      </div>

      <Card className="space-y-5">
        <div>
          <h1 className="font-display text-xl font-bold text-ink">{t('auth.registerTitle')}</h1>
          <p className="mt-1 text-sm text-ink-muted">{t('auth.registerSubtitle')}</p>
        </div>

        {!isConfigured ? (
          <div className="rounded-control border border-warning/40 bg-warning/10 p-3 text-xs text-warning">
            {t('auth.notConfiguredNotice')}
          </div>
        ) : null}

        {error ? (
          <div className="rounded-control border border-danger/40 bg-danger/10 p-3 text-xs text-danger">
            {error}
          </div>
        ) : null}

        {success ? (
          <div className="rounded-control border border-success/40 bg-success/10 p-3 text-xs text-success">
            {t('auth.verifyEmailSuccess')}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="reg-name" className="block text-xs font-medium text-ink">
                {t('auth.displayNameLabel')}
              </label>
              <input
                id="reg-name"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reg-email" className="block text-xs font-medium text-ink">
                {t('auth.emailLabel')}
              </label>
              <input
                id="reg-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reg-password" className="block text-xs font-medium text-ink">
                {t('auth.passwordLabel')}
              </label>
              <input
                id="reg-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reg-confirm" className="block text-xs font-medium text-ink">
                {t('auth.confirmPasswordLabel')}
              </label>
              <input
                id="reg-confirm"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              disabled={submitting || !isConfigured}
            >
              <UserPlus className="h-4 w-4" />
              {submitting ? t('auth.loading') : t('auth.registerAction')}
            </Button>
          </form>
        )}

        <p className="text-center text-xs text-ink-muted">
          {t('auth.haveAccountPrompt')}{' '}
          <Link to="/auth/login" className="font-medium text-accent hover:underline">
            {t('auth.signInLink')}
          </Link>
        </p>
      </Card>
    </div>
  );
};
