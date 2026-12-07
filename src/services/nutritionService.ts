import { supabase } from '@/lib/supabase';
import {
  sumMacros,
  type ActivityLevel,
  type BiologicalSex,
  type FitnessGoal,
  type MealCategory,
} from '@/lib/nutritionEngine';

export interface NutritionProfileRow {
  age: number | null;
  height_cm: number | null;
  weight_kg: number | null;
  sex: BiologicalSex;
  activity_level: ActivityLevel;
  goal: FitnessGoal;
  bmr_estimate: number | null;
  tdee_estimate: number | null;
  calorie_target: number | null;
  protein_target_g: number | null;
  carbs_target_g: number | null;
  fat_target_g: number | null;
  is_manual_override: boolean;
}

export interface LoggedFoodItem {
  id: string;
  meal_id: string;
  meal_category: MealCategory;
  food_name: string;
  quantity: number;
  unit: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export interface DailyNutritionSummary {
  log_date: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

function getClient() {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED');
  return supabase;
}

export async function fetchNutritionProfile(userId: string): Promise<NutritionProfileRow | null> {
  const client = getClient();
  const { data, error } = await client
    .from('nutrition_profiles')
    .select(
      'age, height_cm, weight_kg, sex, activity_level, goal, bmr_estimate, tdee_estimate, calorie_target, protein_target_g, carbs_target_g, fat_target_g, is_manual_override'
    )
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data as NutritionProfileRow | null;
}

export async function saveNutritionProfile(
  userId: string,
  payload: NutritionProfileRow
): Promise<void> {
  const client = getClient();
  const { error } = await client
    .from('nutrition_profiles')
    .upsert({ user_id: userId, ...payload }, { onConflict: 'user_id' });
  if (error) throw error;
}

export async function fetchDailyFoodItems(
  userId: string,
  logDate: string
): Promise<LoggedFoodItem[]> {
  const client = getClient();
  const { data, error } = await client
    .from('nutrition_logs')
    .select(
      `
      id,
      nutrition_meals (
        id, meal_category, sort_order,
        nutrition_food_items (
          id, food_name, quantity, unit, calories, protein_g, carbs_g, fat_g
        )
      )
    `
    )
    .eq('user_id', userId)
    .eq('log_date', logDate)
    .maybeSingle();

  if (error) throw error;
  if (!data) return [];

  const items: LoggedFoodItem[] = [];
  const meals = (
    data as unknown as {
      nutrition_meals: Array<{
        id: string;
        meal_category: MealCategory;
        nutrition_food_items: Array<{
          id: string;
          food_name: string;
          quantity: number;
          unit: string;
          calories: number;
          protein_g: number;
          carbs_g: number;
          fat_g: number;
        }>;
      }>;
    }
  ).nutrition_meals;

  for (const meal of meals ?? []) {
    for (const fi of meal.nutrition_food_items ?? []) {
      items.push({
        id: fi.id,
        meal_id: meal.id,
        meal_category: meal.meal_category,
        food_name: fi.food_name,
        quantity: Number(fi.quantity),
        unit: fi.unit,
        calories: Number(fi.calories),
        protein_g: Number(fi.protein_g),
        carbs_g: Number(fi.carbs_g),
        fat_g: Number(fi.fat_g),
      });
    }
  }
  return items;
}

export async function addFoodItemToLog(
  userId: string,
  logDate: string,
  mealCategory: MealCategory,
  targets: {
    calorie_target: number | null;
    protein_target_g: number | null;
    carbs_target_g: number | null;
    fat_target_g: number | null;
  },
  item: {
    food_name: string;
    quantity: number;
    unit: string;
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
  }
): Promise<void> {
  const client = getClient();

  // 1. Ensure daily nutrition_logs container exists (UNIQUE (user_id, log_date))
  const { data: logRow, error: logErr } = await client
    .from('nutrition_logs')
    .upsert(
      {
        user_id: userId,
        log_date: logDate,
        ...targets,
      },
      { onConflict: 'user_id,log_date' }
    )
    .select('id')
    .single();
  if (logErr || !logRow) throw logErr ?? new Error('Failed to create daily nutrition log');

  // 2. Find or create meal category row
  const { data: existingMeal } = await client
    .from('nutrition_meals')
    .select('id')
    .eq('user_id', userId)
    .eq('nutrition_log_id', logRow.id)
    .eq('meal_category', mealCategory)
    .maybeSingle();

  let mealId = existingMeal?.id as string | undefined;
  if (!mealId) {
    const { data: createdMeal, error: mealErr } = await client
      .from('nutrition_meals')
      .insert({
        user_id: userId,
        nutrition_log_id: logRow.id,
        meal_category: mealCategory,
        sort_order: 0,
      })
      .select('id')
      .single();
    if (mealErr || !createdMeal) throw mealErr ?? new Error('Failed to create meal');
    mealId = createdMeal.id;
  }

  // 3. Insert food item
  const { error: itemErr } = await client.from('nutrition_food_items').insert({
    user_id: userId,
    meal_id: mealId,
    food_name: item.food_name.trim(),
    quantity: item.quantity,
    unit: item.unit.trim() || 'g',
    calories: item.calories,
    protein_g: item.protein_g,
    carbs_g: item.carbs_g,
    fat_g: item.fat_g,
  });
  if (itemErr) throw itemErr;
}

export async function deleteFoodItem(foodItemId: string): Promise<void> {
  const client = getClient();
  const { error } = await client.from('nutrition_food_items').delete().eq('id', foodItemId);
  if (error) throw error;
}

export async function fetchWeeklyNutritionSummary(
  userId: string
): Promise<DailyNutritionSummary[]> {
  const client = getClient();
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 6);
  const startDate = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(cutoff.getDate()).padStart(2, '0')}`;

  const { data, error } = await client
    .from('nutrition_logs')
    .select(
      `
      log_date,
      nutrition_meals (
        nutrition_food_items (calories, protein_g, carbs_g, fat_g)
      )
    `
    )
    .eq('user_id', userId)
    .gte('log_date', startDate)
    .order('log_date', { ascending: true });

  if (error || !data) return [];

  return (
    data as unknown as Array<{
      log_date: string;
      nutrition_meals: Array<{
        nutrition_food_items: Array<{
          calories: number;
          protein_g: number;
          carbs_g: number;
          fat_g: number;
        }>;
      }>;
    }>
  ).map((day) => {
    const allItems = (day.nutrition_meals ?? []).flatMap((m) => m.nutrition_food_items ?? []);
    const totals = sumMacros(allItems);
    return { log_date: day.log_date, ...totals };
  });
}

export interface AiFoodEstimate {
  food_name: string;
  quantity: number;
  unit: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export async function estimateFoodNutritionWithAi(payload: {
  food_name: string;
  quantity: number;
  unit: string;
  language: 'en' | 'ar';
}): Promise<AiFoodEstimate> {
  const client = getClient();
  const { data, error } = await client.functions.invoke('ai-coach', {
    body: {
      mode: 'estimate_food',
      ...payload,
    },
  });
  if (error) {
    throw new Error(error.message);
  }
  const res = data as { estimate?: AiFoodEstimate; error?: string } | null;
  if (!res?.estimate) {
    throw new Error(res?.error ?? 'AI nutrition estimate failed');
  }
  return res.estimate;
}
