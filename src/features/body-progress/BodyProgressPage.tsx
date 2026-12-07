import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Ruler, Scale, Target } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '@/app/providers/AuthProvider';
import { useI18n } from '@/app/providers/I18nProvider';
import { computeBodyWeightTrend, type BodyWeightPoint } from '@/lib/analyticsEngine';
import { getLocalDateString } from '@/lib/workoutCalculations';
import {
  addBodyMeasurement,
  addWeightLog,
  fetchBodyMeasurements,
  fetchTargetWeightGoal,
  fetchWeightLogs,
  saveTargetWeightGoal,
  type BodyMeasurementRow,
  type TargetWeightGoal,
} from '@/services/bodyProgressService';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';

export const BodyProgressPage: React.FC = () => {
  const { t, formatNumber } = useI18n();
  const { user } = useAuth();

  const [weights, setWeights] = useState<BodyWeightPoint[]>([]);
  const [measurements, setMeasurements] = useState<BodyMeasurementRow[]>([]);
  const [goal, setGoal] = useState<TargetWeightGoal | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Weight form
  const [weightDate, setWeightDate] = useState(getLocalDateString());
  const [weightVal, setWeightVal] = useState('');
  const [weightNotes, setWeightNotes] = useState('');

  // Goal form
  const [targetWeightInput, setTargetWeightInput] = useState('');

  // Measurements form
  const [measDate, setMeasDate] = useState(getLocalDateString());
  const [heightCm, setHeightCm] = useState('');
  const [waistCm, setWaistCm] = useState('');
  const [chestCm, setChestCm] = useState('');
  const [armsCm, setArmsCm] = useState('');
  const [thighsCm, setThighsCm] = useState('');
  const [hipsCm, setHipsCm] = useState('');

  const loadAll = useCallback(async () => {
    if (!user) return;
    setError(null);
    try {
      const [w, m, g] = await Promise.all([
        fetchWeightLogs(user.id),
        fetchBodyMeasurements(user.id),
        fetchTargetWeightGoal(user.id),
      ]);
      setWeights(w);
      setMeasurements(m);
      setGoal(g);
      if (g) setTargetWeightInput(String(g.target_value));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load body progress');
    }
  }, [user]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const trend = useMemo(() => computeBodyWeightTrend(weights), [weights]);

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={<Scale className="h-6 w-6" />}
          title={t('nav.bodyProgress')}
          description={t('bodyProgress.signInRequired')}
          action={
            <Link to="/auth/login">
              <Button variant="primary">{t('nav.signIn')}</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const handleAddWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(weightVal);
    if (!num || num <= 0) return;
    setError(null);
    try {
      await addWeightLog(user.id, weightDate, num, weightNotes);
      setWeightVal('');
      setWeightNotes('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save weight');
    }
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(targetWeightInput);
    if (!num || num <= 0) return;
    setError(null);
    try {
      await saveTargetWeightGoal(user.id, num);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save target weight');
    }
  };

  const parseOpt = (v: string) => {
    const n = Number(v);
    return v.trim() === '' || Number.isNaN(n) || n <= 0 ? null : n;
  };

  const handleAddMeasurement = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await addBodyMeasurement(user.id, {
        logged_date: measDate,
        height_cm: parseOpt(heightCm),
        waist_cm: parseOpt(waistCm),
        chest_cm: parseOpt(chestCm),
        arms_cm: parseOpt(armsCm),
        thighs_cm: parseOpt(thighsCm),
        hips_cm: parseOpt(hipsCm),
        notes: null,
      });
      setWaistCm('');
      setChestCm('');
      setArmsCm('');
      setThighsCm('');
      setHipsCm('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save measurements');
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
          {t('nav.bodyProgress')}
        </h1>
        <p className="mt-1 text-sm text-ink-muted">{t('bodyProgress.subtitle')}</p>
      </header>

      {error ? (
        <div className="rounded-control border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-xs text-ink-muted">{t('dashboard.kpiBodyWeight')}</p>
          <p className="mt-1 font-mono text-2xl font-bold text-ink">
            {trend.latest_kg !== null
              ? `${formatNumber(trend.latest_kg)} ${t('dashboard.kgUnit')}`
              : t('dashboard.notLogged')}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-ink-muted">{t('bodyProgress.totalChange')}</p>
          <p className="mt-1 font-mono text-2xl font-bold text-accent">
            {trend.delta_kg !== null
              ? `${trend.delta_kg > 0 ? '+' : ''}${formatNumber(trend.delta_kg)} ${t('dashboard.kgUnit')}`
              : '—'}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-ink-muted">{t('bodyProgress.targetWeight')}</p>
          <p className="mt-1 font-mono text-2xl font-bold text-ink">
            {goal ? `${formatNumber(goal.target_value)} ${t('dashboard.kgUnit')}` : '—'}
          </p>
        </Card>
      </div>

      {/* Weight Chart & Entry Forms */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="space-y-4 lg:col-span-8">
          <h2 className="font-display text-base font-semibold text-ink">
            {t('bodyProgress.weightTrendTitle')}
          </h2>
          {weights.length === 0 ? (
            <p className="py-10 text-center text-sm text-ink-muted">
              {t('bodyProgress.noWeightsYet')}
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={weights}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--color-border))" />
                  <XAxis dataKey="logged_date" stroke="rgb(var(--color-ink-muted))" fontSize={12} />
                  <YAxis stroke="rgb(var(--color-ink-muted))" fontSize={12} domain={['auto', 'auto']} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="weight_kg"
                    name={t('dashboard.kpiBodyWeight')}
                    stroke="rgb(var(--color-accent))"
                    fill="rgb(var(--color-accent) / 0.2)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <div className="space-y-4 lg:col-span-4">
          <Card>
            <form onSubmit={handleAddWeight} className="space-y-3">
              <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
                <Scale className="h-4 w-4 text-accent" />
                {t('bodyProgress.logWeight')}
              </h2>
              <input
                type="date"
                required
                value={weightDate}
                onChange={(e) => setWeightDate(e.target.value)}
                className="w-full rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink"
              />
              <input
                type="number"
                step="0.1"
                min={20}
                max={400}
                required
                value={weightVal}
                onChange={(e) => setWeightVal(e.target.value)}
                placeholder={t('bodyProgress.weightPlaceholder')}
                className="w-full rounded-control border border-border bg-surface-elevated px-3 py-2 font-mono text-sm text-ink"
              />
              <input
                type="text"
                value={weightNotes}
                onChange={(e) => setWeightNotes(e.target.value)}
                placeholder={t('bodyProgress.notesPlaceholder')}
                className="w-full rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink"
              />
              <Button type="submit" variant="primary" size="sm" className="w-full">
                <Plus className="h-4 w-4" />
                {t('bodyProgress.saveEntry')}
              </Button>
            </form>
          </Card>

          <Card>
            <form onSubmit={handleSaveGoal} className="space-y-3">
              <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
                <Target className="h-4 w-4 text-accent" />
                {t('bodyProgress.targetWeight')}
              </h2>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="0.1"
                  min={20}
                  max={400}
                  required
                  value={targetWeightInput}
                  onChange={(e) => setTargetWeightInput(e.target.value)}
                  placeholder="75.0"
                  className="flex-1 rounded-control border border-border bg-surface-elevated px-3 py-2 font-mono text-sm text-ink"
                />
                <Button type="submit" variant="secondary" size="sm">
                  {t('profile.saveChanges')}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      </div>

      {/* Body Measurements Form & Historical Table */}
      <Card className="space-y-4">
        <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
          <Ruler className="h-4 w-4 text-accent" />
          {t('bodyProgress.measurementsTitle')}
        </h2>

        <form onSubmit={handleAddMeasurement} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <input
            type="date"
            required
            value={measDate}
            onChange={(e) => setMeasDate(e.target.value)}
            className="rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink"
          />
          <input
            type="number"
            step="0.1"
            placeholder={t('bodyProgress.heightCm')}
            value={heightCm}
            onChange={(e) => setHeightCm(e.target.value)}
            className="rounded-control border border-border bg-surface-elevated px-3 py-2 font-mono text-sm text-ink"
          />
          <input
            type="number"
            step="0.1"
            placeholder={t('bodyProgress.waistCm')}
            value={waistCm}
            onChange={(e) => setWaistCm(e.target.value)}
            className="rounded-control border border-border bg-surface-elevated px-3 py-2 font-mono text-sm text-ink"
          />
          <input
            type="number"
            step="0.1"
            placeholder={t('bodyProgress.chestCm')}
            value={chestCm}
            onChange={(e) => setChestCm(e.target.value)}
            className="rounded-control border border-border bg-surface-elevated px-3 py-2 font-mono text-sm text-ink"
          />
          <input
            type="number"
            step="0.1"
            placeholder={t('bodyProgress.armsCm')}
            value={armsCm}
            onChange={(e) => setArmsCm(e.target.value)}
            className="rounded-control border border-border bg-surface-elevated px-3 py-2 font-mono text-sm text-ink"
          />
          <input
            type="number"
            step="0.1"
            placeholder={t('bodyProgress.thighsCm')}
            value={thighsCm}
            onChange={(e) => setThighsCm(e.target.value)}
            className="rounded-control border border-border bg-surface-elevated px-3 py-2 font-mono text-sm text-ink"
          />
          <input
            type="number"
            step="0.1"
            placeholder={t('bodyProgress.hipsCm')}
            value={hipsCm}
            onChange={(e) => setHipsCm(e.target.value)}
            className="rounded-control border border-border bg-surface-elevated px-3 py-2 font-mono text-sm text-ink"
          />
          <Button type="submit" variant="primary" size="sm">
            <Plus className="h-4 w-4" />
            {t('bodyProgress.saveEntry')}
          </Button>
        </form>

        {measurements.length > 0 ? (
          <div className="overflow-x-auto pt-2">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-border text-ink-muted">
                  <th className="py-2 text-start">{t('bodyProgress.dateCol')}</th>
                  <th className="py-2 text-start">{t('bodyProgress.waistCm')}</th>
                  <th className="py-2 text-start">{t('bodyProgress.chestCm')}</th>
                  <th className="py-2 text-start">{t('bodyProgress.armsCm')}</th>
                  <th className="py-2 text-start">{t('bodyProgress.thighsCm')}</th>
                  <th className="py-2 text-start">{t('bodyProgress.hipsCm')}</th>
                </tr>
              </thead>
              <tbody>
                {measurements.map((m) => (
                  <tr key={m.id} className="border-b border-border/50 font-mono">
                    <td className="py-2 text-ink">{m.logged_date}</td>
                    <td className="py-2 text-ink">{m.waist_cm ?? '—'}</td>
                    <td className="py-2 text-ink">{m.chest_cm ?? '—'}</td>
                    <td className="py-2 text-ink">{m.arms_cm ?? '—'}</td>
                    <td className="py-2 text-ink">{m.thighs_cm ?? '—'}</td>
                    <td className="py-2 text-ink">{m.hips_cm ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Card>
    </div>
  );
};
