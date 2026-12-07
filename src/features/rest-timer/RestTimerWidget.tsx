import React from 'react';
import { Bell, BellOff, Minus, Pause, Play, Plus, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { useI18n } from '@/app/providers/I18nProvider';
import type { RestTimerState } from '@/hooks/useRestTimer';
import { formatDurationClock } from '@/lib/workoutCalculations';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

interface RestTimerWidgetProps {
  timer: RestTimerState;
}

const PRESETS = [60, 90, 120, 150, 180];

export const RestTimerWidget: React.FC<RestTimerWidgetProps> = ({ timer }) => {
  const { t } = useI18n();
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const progress =
    timer.durationSeconds > 0
      ? Math.min(1, Math.max(0, timer.remainingSeconds / timer.durationSeconds))
      : 0;
  const strokeDashoffset = circumference * (1 - progress);

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-base font-semibold text-ink">{t('restTimer.title')}</h2>
        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => timer.setSoundEnabled(!timer.soundEnabled)}
            aria-label={t('restTimer.toggleSound')}
          >
            {timer.soundEnabled ? (
              <Volume2 className="h-4 w-4 text-accent" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void timer.requestNotificationPermission()}
            aria-label={t('restTimer.toggleNotifications')}
          >
            {timer.notificationsEnabled && timer.permissionState === 'granted' ? (
              <Bell className="h-4 w-4 text-accent" />
            ) : (
              <BellOff className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>

      {/* Circular Countdown */}
      <div className="flex flex-col items-center justify-center py-2">
        <div className="relative flex h-32 w-32 items-center justify-center">
          <svg className="h-32 w-32 -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
            <circle
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke="rgb(var(--color-border))"
              strokeWidth="8"
            />
            <circle
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke="rgb(var(--color-accent))"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-300"
            />
          </svg>
          <span className="absolute font-mono text-2xl font-bold tabular-nums text-ink">
            {formatDurationClock(timer.remainingSeconds)}
          </span>
        </div>

        {/* Controls */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => timer.adjustSeconds(-15)}>
            <Minus className="h-3.5 w-3.5" />
            15s
          </Button>
          {timer.isRunning ? (
            <Button variant="primary" size="sm" onClick={timer.pause}>
              <Pause className="h-4 w-4" />
              {t('restTimer.pause')}
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              onClick={() => (timer.remainingSeconds === 0 ? timer.start() : timer.resume())}
            >
              <Play className="h-4 w-4" />
              {timer.remainingSeconds === timer.durationSeconds || timer.remainingSeconds === 0
                ? t('restTimer.start')
                : t('restTimer.resume')}
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => timer.reset()}>
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
          <Button variant="secondary" size="sm" onClick={() => timer.adjustSeconds(15)}>
            <Plus className="h-3.5 w-3.5" />
            15s
          </Button>
        </div>

        {/* Presets */}
        <div className="mt-3 flex flex-wrap justify-center gap-1.5">
          {PRESETS.map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => timer.setDurationSeconds(sec)}
              className={`rounded-control border px-2 py-1 font-mono text-xs transition-colors ${
                timer.durationSeconds === sec
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-border bg-surface-elevated text-ink-muted hover:text-ink'
              }`}
            >
              {sec}s
            </button>
          ))}
        </div>
      </div>

      {/* Honest permission status feedback */}
      {timer.permissionState === 'denied' ? (
        <p className="text-center text-xs text-warning">{t('restTimer.permissionDenied')}</p>
      ) : null}
      {timer.permissionState === 'unsupported' ? (
        <p className="text-center text-xs text-ink-muted">{t('restTimer.permissionUnsupported')}</p>
      ) : null}
    </Card>
  );
};
