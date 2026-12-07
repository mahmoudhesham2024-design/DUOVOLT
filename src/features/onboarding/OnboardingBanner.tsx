import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Dumbbell, Sparkles } from 'lucide-react';
import { useI18n } from '@/app/providers/I18nProvider';
import { useAuth } from '@/app/providers/AuthProvider';
import { provisionInitialTemplate } from '@/services/profileService';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

interface OnboardingBannerProps {
  onProvisioned?: () => void;
}

export const OnboardingBanner: React.FC<OnboardingBannerProps> = ({ onProvisioned }) => {
  const { t } = useI18n();
  const { user, profile, refreshProfile } = useAuth();

  const [provisioning, setProvisioning] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (profile?.onboarding_completed) {
    return null;
  }

  const handleProvision = async () => {
    if (!user) {
      setError(t('onboarding.signInToProvision'));
      return;
    }
    setError(null);
    setFeedback(null);
    setProvisioning(true);
    try {
      const result = await provisionInitialTemplate();
      await refreshProfile();
      onProvisioned?.();
      setFeedback(
        result.already_provisioned
          ? t('onboarding.alreadyProvisioned')
          : t('onboarding.provisionSuccess')
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Provisioning failed');
    } finally {
      setProvisioning(false);
    }
  };

  return (
    <Card elevated className="space-y-4 border-accent/35">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
          <Sparkles className="h-5 w-5" />
        </div>
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">
            {t('onboarding.title')}
          </h2>
          <p className="mt-1 text-sm text-ink-muted">{t('onboarding.description')}</p>
        </div>
      </div>

      {feedback ? (
        <div className="flex items-center gap-2 rounded-control border border-success/40 bg-success/10 p-3 text-xs text-success">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      ) : null}

      {error ? (
        <div className="rounded-control border border-danger/40 bg-danger/10 p-3 text-xs text-danger">
          {error}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-3">
        {user ? (
          <Button variant="primary" onClick={handleProvision} disabled={provisioning}>
            <Dumbbell className="h-4 w-4" />
            {provisioning ? t('onboarding.provisioning') : t('onboarding.provisionButton')}
          </Button>
        ) : (
          <Link to="/auth/login">
            <Button variant="primary">{t('nav.signIn')}</Button>
          </Link>
        )}
        <Link to="/workouts">
          <Button variant="secondary">{t('dashboard.createSplitCta')}</Button>
        </Link>
      </div>
    </Card>
  );
};
