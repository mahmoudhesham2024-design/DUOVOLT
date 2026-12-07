import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calculator, Info, Plus, Save, Sparkles, Trash2, Utensils } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '@/app/providers/AuthProvider';
import { useI18n } from '@/app/providers/I18nProvider';
import {
  calculateNutritionEstimates,
  computeRemainingCalories,
  sumMacros,
  type ActivityLevel,
  type BiologicalSex,
  type FitnessGoal,
  type MealCategory,
} from '@/lib/nutritionEngine';
import { getLocalDateString } from '@/lib/workoutCalculations';
import {
  addFoodItemToLog,
  deleteFoodItem,
  estimateFoodNutritionWithAi,
  fetchDailyFoodItems,
  fetchNutritionProfile,
  fetchWeeklyNutritionSummary,
  saveNutritionProfile,
  type DailyNutritionSummary,
  type LoggedFoodItem,
} from '@/services/nutritionService';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ProgressRing } from '@/components/ui/ProgressRing';

const MEAL_CATEGORIES: MealCategory[] = [
  'breakfast',
  'lunch',
  'dinner',
  'snack',
  'pre_workout',
  'post_workout',
];

function parseClamped(raw: string, fallback: number, min: number, max: number): number {
  const n = Number(raw);
  if (!raw.trim() || !Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export const NutritionPage: React.FC = () => {
  const { t, language, formatNumber } = useI18n();
  const { user } = useAuth();

  const [logDate, setLogDate] = useState(getLocalDateString());
  const [foodItems, setFoodItems] = useState<LoggedFoodItem[]>([]);
  const [weeklyData, setWeeklyData] = useState<DailyNutritionSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  // Calculator inputs stored as strings so mobile users can clear fields cleanly (AUD-032)
  const [ageStr, setAgeStr] = useState('25');
  const [heightStr, setHeightStr] = useState('175');
  const [weightStr, setWeightStr] = useState('75');
  const [sex, setSex] = useState<BiologicalSex>('unspecified');
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>('moderately_active');
  const [goal, setGoal] = useState<FitnessGoal>('maintain');
  const [isManualOverride, setIsManualOverride] = useState(false);

  // Editable target strings (AUD-032)
  const [calTargetStr, setCalTargetStr] = useState('2400');
  const [proteinTargetStr, setProteinTargetStr] = useState('150');
  const [carbsTargetStr, setCarbsTargetStr] = useState('280');
  const [fatTargetStr, setFatTargetStr] = useState('65');

  // Food entry form
  const [mealCat, setMealCat] = useState<MealCategory>('breakfast');
  const [foodName, setFoodName] = useState('');
  const [quantity, setQuantity] = useState('100');
  const [unit, setUnit] = useState('g');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');

  // AI Food Estimator state (CR-001)
  const [estimatingAi, setEstimatingAi] = useState(false);
  const [aiEstimateNotice, setAiEstimateNotice] = useState(false);

  const parsedAge = parseClamped(ageStr, 25, 13, 120);
  const parsedHeight = parseClamped(heightStr, 175, 100, 250);
  const parsedWeight = parseClamped(weightStr, 75, 30, 300);

  const estimates = useMemo(
    () =>
      calculateNutritionEstimates({
        age: Math.round(parsedAge),
        height_cm: parsedHeight,
        weight_kg: parsedWeight,
        sex,
        activity_level: activityLevel,
        goal,
      }),
    [parsedAge, parsedHeight, parsedWeight, sex, activityLevel, goal]
  );

  useEffect(() => {
    if (!isManualOverride) {
      setCalTargetStr(String(estimates.target_calories));
      setProteinTargetStr(String(estimates.protein_g));
      setCarbsTargetStr(String(estimates.carbs_g));
      setFatTargetStr(String(estimates.fat_g));
    }
  }, [estimates, isManualOverride]);

  const calTarget = parseClamped(calTargetStr, 0, 0, 15000);
  const proteinTarget = parseClamped(proteinTargetStr, 0, 0, 1000);
  const carbsTarget = parseClamped(carbsTargetStr, 0, 0, 2000);
  const fatTarget = parseClamped(fatTargetStr, 0, 0, 500);

  const loadData = useCallback(async () => {
    if (!user) return;
    setError(null);
    try {
      const [prof, items, weekly] = await Promise.all([
        fetchNutritionProfile(user.id),
        fetchDailyFoodItems(user.id, logDate),
        fetchWeeklyNutritionSummary(user.id),
      ]);
      if (prof) {
        if (prof.age) setAgeStr(String(prof.age));
        if (prof.height_cm) setHeightStr(String(Number(prof.height_cm)));
        if (prof.weight_kg) setWeightStr(String(Number(prof.weight_kg)));
        setSex(prof.sex);
        setActivityLevel(prof.activity_level);
        setGoal(prof.goal);
        setIsManualOverride(prof.is_manual_override);
        if (prof.is_manual_override && prof.calorie_target !== null) {
          setCalTargetStr(String(Number(prof.calorie_target)));
          setProteinTargetStr(String(Number(prof.protein_target_g ?? 0)));
          setCarbsTargetStr(String(Number(prof.carbs_target_g ?? 0)));
          setFatTargetStr(String(Number(prof.fat_target_g ?? 0)));
        }
      }
      setFoodItems(items);
      setWeeklyData(weekly);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load nutrition data');
    }
  }, [user, logDate]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const consumed = useMemo(() => sumMacros(foodItems), [foodItems]);
  const remainingCalories = computeRemainingCalories(calTarget, consumed.calories);
  const caloriePct = calTarget > 0 ? Math.min(100, Math.round((consumed.calories / calTarget) * 100)) : 0;

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={<Utensils className="h-6 w-6" />}
          title={t('nav.nutrition')}
          description={t('nutrition.signInRequired')}
          action={
            <Link to="/auth/login">
              <Button variant="primary">{t('nav.signIn')}</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const handleSaveProfile = async () => {
    setError(null);
    setSavedNotice(false);
    try {
      const safeAge = Math.round(parseClamped(ageStr, 25, 13, 120));
      const safeHeight = parseClamped(heightStr, 175, 100, 250);
      const safeWeight = parseClamped(weightStr, 75, 30, 300);

      setAgeStr(String(safeAge));
      setHeightStr(String(safeHeight));
      setWeightStr(String(safeWeight));

      await saveNutritionProfile(user.id, {
        age: safeAge,
        height_cm: safeHeight,
        weight_kg: safeWeight,
        sex,
        activity_level: activityLevel,
        goal,
        bmr_estimate: estimates.bmr,
        tdee_estimate: estimates.tdee,
        calorie_target: calTarget,
        protein_target_g: proteinTarget,
        carbs_target_g: carbsTarget,
        fat_target_g: fatTarget,
        is_manual_override: isManualOverride,
      });
      setSavedNotice(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save nutrition profile');
    }
  };

  // CR-001: Estimate food macros via Gemini Edge Function without auto-inserting to DB
  const handleEstimateWithAi = async () => {
    const trimmedName = foodName.trim();
    const qtyNum = Number(quantity);
    if (!trimmedName || !Number.isFinite(qtyNum) || qtyNum <= 0) {
      setError(t('nutrition.aiEstimateMissingInput'));
      return;
    }
    setError(null);
    setAiEstimateNotice(false);
    setEstimatingAi(true);
    try {
      const est = await estimateFoodNutritionWithAi({
        food_name: trimmedName,
        quantity: qtyNum,
        unit: unit.trim() || 'g',
        language,
      });
      setCalories(String(est.calories));
      setProtein(String(est.protein_g));
      setCarbs(String(est.carbs_g));
      setFat(String(est.fat_g));
      if (!unit.trim() && est.unit) {
        setUnit(est.unit);
      }
      setAiEstimateNotice(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI estimate failed');
    } finally {
      setEstimatingAi(false);
    }
  };

  const handleAddFood = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!foodName.trim()) return;
    setError(null);
    try {
      await addFoodItemToLog(
        user.id,
        logDate,
        mealCat,
        {
          calorie_target: calTarget,
          protein_target_g: proteinTarget,
          carbs_target_g: carbsTarget,
          fat_target_g: fatTarget,
        },
        {
          food_name: foodName,
          quantity: Math.max(0.1, Number(quantity) || 1),
          unit,
          calories: Math.max(0, Number(calories) || 0),
          protein_g: Math.max(0, Number(protein) || 0),
          carbs_g: Math.max(0, Number(carbs) || 0),
          fat_g: Math.max(0, Number(fat) || 0),
        }
      );
      setFoodName('');
      setCalories('');
      setProtein('');
      setCarbs('');
      setFat('');
      setAiEstimateNotice(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log food');
    }
  };

  const macroBar = (label: string, current: number, target: number) => {
    const pct = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;
    return (
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs">
          <span className="font-medium text-ink">{label}</span>
          <span className="font-mono text-ink-muted">
            {formatNumber(current)}{t('nutrition.gramUnit')} / {formatNumber(target)}{t('nutrition.gramUnit')}
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-elevated">
          <div className="h-full rounded-full bg-accent transition-all duration-500" style={{ width: `${pct}%` }} />
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 dv-animate-in">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            {t('nav.nutrition')}
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-muted">
            <Info className="h-3.5 w-3.5 shrink-0 text-accent" />
            {t('nutrition.estimateDisclaimer')}
          </p>
        </div>
        <input
          type="date"
          value={logDate}
          onChange={(e) => setLogDate(e.target.value)}
          className="rounded-control border border-border bg-surface px-3 py-2 text-sm text-ink"
        />
      </header>

      {error ? (
        <div className="rounded-control border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      {savedNotice ? (
        <div className="rounded-control border border-success/40 bg-success/10 p-3 text-sm text-success">
          {t('nutrition.targetsSaved')}
        </div>
      ) : null}

      {/* Daily Progress Overview with Animated Calorie Ring */}
      <Card className="flex flex-wrap items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <ProgressRing value={caloriePct} size={92} strokeWidth={8} label={`${caloriePct}%`} sublabel="kcal" />
          <div className="space-y-1">
            <p className="text-xs font-medium text-ink-muted">{t('nutrition.consumed')}</p>
            <p className="font-mono text-2xl font-bold tabular-nums text-ink">
              {formatNumber(consumed.calories)}{' '}
              <span className="text-sm font-normal text-ink-muted">/ {formatNumber(calTarget)} kcal</span>
            </p>
            <p className={`font-mono text-xs font-medium ${remainingCalories < 0 ? 'text-warning' : 'text-success'}`}>
              {t('nutrition.remaining')}: {formatNumber(remainingCalories)} kcal
            </p>
          </div>
        </div>

        <div className="grid min-w-[260px] flex-1 grid-cols-1 gap-4 sm:grid-cols-3">
          {macroBar(t('nutrition.protein'), consumed.protein_g, proteinTarget)}
          {macroBar(t('nutrition.carbs'), consumed.carbs_g, carbsTarget)}
          {macroBar(t('nutrition.fat'), consumed.fat_g, fatTarget)}
        </div>
      </Card>

      {/* Food Logging & Calculator Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Food Logger */}
        <div className="space-y-4 lg:col-span-7">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-ink">
                {t('nutrition.logFoodTitle')}
              </h2>
              <Button
                variant="secondary"
                size="sm"
                disabled={estimatingAi || !foodName.trim()}
                onClick={() => void handleEstimateWithAi()}
              >
                <Sparkles className="h-3.5 w-3.5 text-accent" />
                {estimatingAi ? t('nutrition.estimatingAi') : t('nutrition.estimateWithAi')}
              </Button>
            </div>

            {aiEstimateNotice ? (
              <div className="flex items-center gap-2 rounded-control border border-accent/40 bg-accent/10 p-2.5 text-xs text-accent">
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>{t('nutrition.aiEstimateReviewNotice')}</span>
              </div>
            ) : null}

            <form onSubmit={handleAddFood} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <select
                value={mealCat}
                onChange={(e) => setMealCat(e.target.value as MealCategory)}
                className="col-span-2 rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink"
              >
                {MEAL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t(`nutrition.meals.${c}`)}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={foodName}
                onChange={(e) => setFoodName(e.target.value)}
                placeholder={t('nutrition.foodNamePlaceholder')}
                className="col-span-2 rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink"
              />
              <input
                type="text"
                inputMode="decimal"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder={t('nutrition.qtyPlaceholder')}
                className="rounded-control border border-border bg-surface-elevated px-3 py-2 font-mono text-sm text-ink"
              />
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="g / cup"
                className="rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink"
              />
              <input
                type="text"
                inputMode="decimal"
                required
                value={calories}
                onChange={(e) => setCalories(e.target.value)}
                placeholder="kcal"
                className="rounded-control border border-border bg-surface-elevated px-3 py-2 font-mono text-sm text-ink"
              />
              <input
                type="text"
                inputMode="decimal"
                value={protein}
                onChange={(e) => setProtein(e.target.value)}
                placeholder={`${t('nutrition.protein')} (${t('nutrition.gramUnit')})`}
                className="rounded-control border border-border bg-surface-elevated px-3 py-2 font-mono text-sm text-ink"
              />
              <input
                type="text"
                inputMode="decimal"
                value={carbs}
                onChange={(e) => setCarbs(e.target.value)}
                placeholder={`${t('nutrition.carbs')} (${t('nutrition.gramUnit')})`}
                className="rounded-control border border-border bg-surface-elevated px-3 py-2 font-mono text-sm text-ink"
              />
              <input
                type="text"
                inputMode="decimal"
                value={fat}
                onChange={(e) => setFat(e.target.value)}
                placeholder={`${t('nutrition.fat')} (${t('nutrition.gramUnit')})`}
                className="rounded-control border border-border bg-surface-elevated px-3 py-2 font-mono text-sm text-ink"
              />
              <Button type="submit" variant="primary" size="sm" className="col-span-2">
                <Plus className="h-4 w-4" />
                {t('nutrition.addFoodAction')}
              </Button>
            </form>

            {foodItems.length === 0 ? (
              <p className="py-4 text-center text-xs text-ink-muted">
                {t('nutrition.emptyDayLog')}
              </p>
            ) : (
              <div className="space-y-2 border-t border-border pt-3">
                {foodItems.map((fi) => (
                  <div
                    key={fi.id}
                    className="flex items-center justify-between gap-2 rounded-control border border-border bg-surface-elevated/60 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">
                        {fi.food_name}{' '}
                        <span className="font-mono text-xs text-ink-muted">
                          ({fi.quantity} {fi.unit})
                        </span>
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                        <Badge tone="neutral">{t(`nutrition.meals.${fi.meal_category}`)}</Badge>
                        <Badge tone="accent" className="font-mono">
                          {formatNumber(fi.calories)} {t('nutrition.kcalUnit')}
                        </Badge>
                        <Badge tone="neutral" className="font-mono">
                          {t('nutrition.protein')}: {formatNumber(fi.protein_g)} {t('nutrition.gramUnit')}
                        </Badge>
                        <Badge tone="neutral" className="font-mono">
                          {t('nutrition.carbs')}: {formatNumber(fi.carbs_g)} {t('nutrition.gramUnit')}
                        </Badge>
                        <Badge tone="neutral" className="font-mono">
                          {t('nutrition.fat')}: {formatNumber(fi.fat_g)} {t('nutrition.gramUnit')}
                        </Badge>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void deleteFoodItem(fi.id).then(loadData)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-danger" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* 7-Day Weekly Summary */}
          <Card className="space-y-3">
            <h2 className="font-display text-base font-semibold text-ink">
              {t('nutrition.weeklySummaryTitle')}
            </h2>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--color-border))" />
                  <XAxis dataKey="log_date" stroke="rgb(var(--color-ink-muted))" fontSize={12} />
                  <YAxis stroke="rgb(var(--color-ink-muted))" fontSize={12} />
                  <Tooltip />
                  <Bar
                    dataKey="calories"
                    name="kcal"
                    fill="rgb(var(--color-accent))"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>

        {/* BMR / TDEE Calculator & Manual Targets (AUD-032 string-backed mobile inputs) */}
        <Card className="space-y-4 lg:col-span-5">
          <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
            <Calculator className="h-4 w-4 text-accent" />
            {t('nutrition.calculatorTitle')}
          </h2>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-xs text-ink-muted">
              <span>{t('nutrition.age')}</span>
              <input
                type="text"
                inputMode="numeric"
                value={ageStr}
                onChange={(e) => setAgeStr(e.target.value.replace(/[^0-9]/g, ''))}
                className="w-full rounded-control border border-border bg-surface-elevated px-3 py-1.5 font-mono text-sm text-ink"
              />
            </label>
            <label className="space-y-1 text-xs text-ink-muted">
              <span>{t('bodyProgress.heightCm')}</span>
              <input
                type="text"
                inputMode="decimal"
                value={heightStr}
                onChange={(e) => setHeightStr(e.target.value.replace(/[^0-9.]/g, ''))}
                className="w-full rounded-control border border-border bg-surface-elevated px-3 py-1.5 font-mono text-sm text-ink"
              />
            </label>
            <label className="space-y-1 text-xs text-ink-muted">
              <span>{t('bodyProgress.weightPlaceholder')}</span>
              <input
                type="text"
                inputMode="decimal"
                value={weightStr}
                onChange={(e) => setWeightStr(e.target.value.replace(/[^0-9.]/g, ''))}
                className="w-full rounded-control border border-border bg-surface-elevated px-3 py-1.5 font-mono text-sm text-ink"
              />
            </label>
            <label className="space-y-1 text-xs text-ink-muted">
              <span>{t('nutrition.sex')}</span>
              <select
                value={sex}
                onChange={(e) => setSex(e.target.value as BiologicalSex)}
                className="w-full rounded-control border border-border bg-surface-elevated px-2 py-1.5 text-sm text-ink"
              >
                <option value="male">{t('nutrition.sexMale')}</option>
                <option value="female">{t('nutrition.sexFemale')}</option>
                <option value="unspecified">{t('nutrition.sexUnspecified')}</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <select
              value={activityLevel}
              onChange={(e) => setActivityLevel(e.target.value as ActivityLevel)}
              className="rounded-control border border-border bg-surface-elevated px-2 py-2 text-sm text-ink"
            >
              <option value="sedentary">{t('nutrition.activity.sedentary')}</option>
              <option value="lightly_active">{t('nutrition.activity.lightly_active')}</option>
              <option value="moderately_active">{t('nutrition.activity.moderately_active')}</option>
              <option value="very_active">{t('nutrition.activity.very_active')}</option>
              <option value="extra_active">{t('nutrition.activity.extra_active')}</option>
            </select>

            <select
              value={goal}
              onChange={(e) => setGoal(e.target.value as FitnessGoal)}
              className="rounded-control border border-border bg-surface-elevated px-2 py-2 text-sm text-ink"
            >
              <option value="cut">{t('nutrition.goals.cut')}</option>
              <option value="maintain">{t('nutrition.goals.maintain')}</option>
              <option value="bulk">{t('nutrition.goals.bulk')}</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-control border border-border bg-surface-elevated/60 p-3 font-mono text-xs">
            <span>BMR: {formatNumber(estimates.bmr)}</span>
            <span>TDEE: {formatNumber(estimates.tdee)}</span>
            <span>
              {t('nutrition.goals.cut')}: {formatNumber(estimates.cutting_calories)}
            </span>
            <span>
              {t('nutrition.goals.bulk')}: {formatNumber(estimates.bulking_calories)}
            </span>
          </div>

          <label className="flex items-center gap-2 text-xs text-ink">
            <input
              type="checkbox"
              checked={isManualOverride}
              onChange={(e) => setIsManualOverride(e.target.checked)}
              className="accent-accent"
            />
            <span>{t('nutrition.manualOverrideLabel')}</span>
          </label>

          {isManualOverride ? (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={calTargetStr}
                onChange={(e) => setCalTargetStr(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="kcal"
                className="rounded-control border border-border bg-surface-elevated px-2 py-1.5 font-mono text-sm text-ink"
              />
              <input
                type="text"
                inputMode="decimal"
                value={proteinTargetStr}
                onChange={(e) => setProteinTargetStr(e.target.value.replace(/[^0-9.]/g, ''))}
                placeholder={`P (${t('nutrition.gramUnit')})`}
                className="rounded-control border border-border bg-surface-elevated px-2 py-1.5 font-mono text-sm text-ink"
              />
              <input
                type="text"
                inputMode="decimal"
                value={carbsTargetStr}
                onChange={(e) => setCarbsTargetStr(e.target.value.replace(/[^0-9.]/g, ''))}
                placeholder={`C (${t('nutrition.gramUnit')})`}
                className="rounded-control border border-border bg-surface-elevated px-2 py-1.5 font-mono text-sm text-ink"
              />
              <input
                type="text"
                inputMode="decimal"
                value={fatTargetStr}
                onChange={(e) => setFatTargetStr(e.target.value.replace(/[^0-9.]/g, ''))}
                placeholder={`F (${t('nutrition.gramUnit')})`}
                className="rounded-control border border-border bg-surface-elevated px-2 py-1.5 font-mono text-sm text-ink"
              />
            </div>
          ) : null}

          <Button
            variant="primary"
            size="sm"
            className="w-full"
            onClick={() => void handleSaveProfile()}
          >
            <Save className="h-4 w-4" />
            {t('nutrition.saveTargets')}
          </Button>
        </Card>
      </div>
    </div>
  );
};
