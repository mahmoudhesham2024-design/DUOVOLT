import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogIn, Zap } from 'lucide-react';
import { useI18n } from '@/app/providers/I18nProvider';
import { useAuth } from '@/app/providers/AuthProvider';
import { signInWithEmail } from '@/services/authService';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export const LoginPage: React.FC = () => {
  const { t } = useI18n();
  const { isConfigured } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await signInWithEmail(email, password);
      if (result.error) {
        setError(result.error);
      } else {
        navigate('/');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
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
          <h1 className="font-display text-xl font-bold text-ink">{t('auth.loginTitle')}</h1>
          <p className="mt-1 text-sm text-ink-muted">{t('auth.loginSubtitle')}</p>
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

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="block text-xs font-medium text-ink">
              {t('auth.emailLabel')}
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="block text-xs font-medium text-ink">
                {t('auth.passwordLabel')}
              </label>
              <Link to="/auth/forgot-password" className="text-xs text-accent hover:underline">
                {t('auth.forgotLink')}
              </Link>
            </div>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={submitting || !isConfigured}
          >
            <LogIn className="h-4 w-4" />
            {submitting ? t('auth.loading') : t('auth.signInAction')}
          </Button>
        </form>

        <p className="text-center text-xs text-ink-muted">
          {t('auth.noAccountPrompt')}{' '}
          <Link to="/auth/register" className="font-medium text-accent hover:underline">
            {t('auth.createAccountLink')}
          </Link>
        </p>
      </Card>
    </div>
  );
};
