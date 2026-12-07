import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Bell, CheckCircle2, Lock, Save } from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';
import { useI18n } from '@/app/providers/I18nProvider';
import {
  calculateRestAwareStreak,
  evaluatePersonalMilestones,
} from '@/lib/consistencyEngine';
import { getLocalDateString } from '@/lib/workoutCalculations';
import {
  fetchConsistencyBundle,
  fetchNotificationPreferences,
  saveNotificationPreferences,
  syncUnlockedMilestones,
  type ConsistencyDataBundle,
  type NotificationPreferencesRow,
} from '@/services/phase7Service';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';

export const AchievementsPage: React.FC = () => {
  const { t } = useI18n();
  const { user } = useAuth();

  const [bundle, setBundle] = useState<ConsistencyDataBundle | null>(null);
  const [prefs, setPrefs] = useState<NotificationPreferencesRow | null>(null);
  const [permission, setPermission] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );
  const [savedMsg, setSavedMsg] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    setError(null);
    try {
      const [b, p] = await Promise.all([
        fetchConsistencyBundle(user.id),
        fetchNotificationPreferences(user.id),
      ]);
      setBundle(b);
      setPrefs(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load milestones');
    }
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const milestones = useMemo(() => {
    const completedDates = (bundle?.sessions ?? []).map((s) => s.session_date);
    const streak = calculateRestAwareStreak(
      completedDates,
      bundle?.restDayOfWeeks ?? [],
      getLocalDateString()
    );
    return evaluatePersonalMilestones({
      completedWorkouts: bundle?.sessions.length ?? 0,
      prCount: bundle?.prCount ?? 0,
      activeStreak: streak,
      latestWeightKg: bundle?.latestWeightKg ?? null,
      targetWeightKg: bundle?.targetWeightKg ?? null,
    });
  }, [bundle]);

  useEffect(() => {
    if (!user || !bundle) return;
    const unlockedKeys = milestones.filter((m) => m.unlocked).map((m) => m.key);
    void syncUnlockedMilestones(user.id, unlockedKeys);
  }, [user, bundle, milestones]);

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={<Award className="h-6 w-6" />}
          title={t('nav.achievements')}
          description={t('achievements.signInRequired')}
          action={
            <Link to="/auth/login">
              <Button variant="primary">{t('nav.signIn')}</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const togglePref = (key: keyof Omit<NotificationPreferencesRow, 'reminder_time'>) => {
    setSavedMsg(false);
    setPrefs((prev) => (prev ? { ...prev, [key]: !prev[key] } : prev));
  };

  const handleSavePrefs = async () => {
    if (!prefs) return;
    setError(null);
    setSavedMsg(false);
    try {
      await saveNotificationPreferences(user.id, prefs);
      setSavedMsg(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save notification preferences');
    }
  };

  const requestBrowserPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermission('unsupported');
      return;
    }
    const res = await Notification.requestPermission();
    setPermission(res);
  };

  const prefFields: Array<keyof Omit<NotificationPreferencesRow, 'reminder_time'>> = [
    'workout_reminders',
    'rest_timer_alerts',
    'weight_reminders',
    'measurement_reminders',
    'weekly_reports',
    'pr_alerts',
    'milestone_alerts',
  ];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
          {t('nav.achievements')}
        </h1>
        <p className="mt-1 text-sm text-ink-muted">{t('achievements.subtitle')}</p>
      </header>

      {error ? (
        <div className="rounded-control border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      {/* Personal-Only Achievements Grid (No Leaderboards) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {milestones.map((m) => (
          <Card
            key={m.key}
            className={`space-y-2 ${m.unlocked ? 'border-accent/50' : 'opacity-65'}`}
          >
            <div className="flex items-center justify-between">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-control ${
                  m.unlocked ? 'bg-accent/15 text-accent' : 'bg-surface-elevated text-ink-muted'
                }`}
              >
                {m.unlocked ? <CheckCircle2 className="h-5 w-5" /> : <Lock className="h-4 w-4" />}
              </div>
              <Badge tone={m.unlocked ? 'success' : 'neutral'}>
                {m.unlocked ? t('achievements.unlocked') : t('achievements.locked')}
              </Badge>
            </div>
            <h2 className="font-display text-sm font-semibold text-ink">{t(m.titleKey)}</h2>
            <p className="text-xs text-ink-muted">{t(m.descKey)}</p>
          </Card>
        ))}
      </div>

      {/* Notification Preferences & Honest Permission Manager */}
      {prefs ? (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-accent" />
              <h2 className="font-display text-base font-semibold text-ink">
                {t('notifications.title')}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <Badge
                tone={
                  permission === 'granted'
                    ? 'success'
                    : permission === 'denied'
                    ? 'warning'
                    : 'neutral'
                }
              >
                {t(`notifications.perm_${permission}`)}
              </Badge>
              {permission === 'default' ? (
                <Button variant="secondary" size="sm" onClick={() => void requestBrowserPermission()}>
                  {t('notifications.enableBrowserBtn')}
                </Button>
              ) : null}
            </div>
          </div>

          {savedMsg ? (
            <div className="rounded-control border border-success/40 bg-success/10 p-2.5 text-xs text-success">
              {t('notifications.saved')}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {prefFields.map((field) => (
              <label
                key={field}
                className="flex cursor-pointer items-center justify-between rounded-control border border-border bg-surface-elevated/50 px-3 py-2.5 text-sm text-ink"
              >
                <span>{t(`notifications.fields.${field}`)}</span>
                <input
                  type="checkbox"
                  checked={prefs[field]}
                  onChange={() => togglePref(field)}
                  className="accent-accent"
                />
              </label>
            ))}
          </div>

          <Button variant="primary" size="sm" onClick={() => void handleSavePrefs()}>
            <Save className="h-4 w-4" />
            {t('profile.saveChanges')}
          </Button>
        </Card>
      ) : null}
    </div>
  );
};
