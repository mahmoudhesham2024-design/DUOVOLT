export type BiologicalSex = 'male' | 'female' | 'unspecified';

export type ActivityLevel =
  | 'sedentary'
  | 'lightly_active'
  | 'moderately_active'
  | 'very_active'
  | 'extra_active';

export type FitnessGoal = 'cut' | 'maintain' | 'bulk';

export type MealCategory =
  | 'breakfast'
  | 'lunch'
  | 'dinner'
  | 'snack'
  | 'pre_workout'
  | 'post_workout';

export interface NutritionInputs {
  age: number;
  height_cm: number;
  weight_kg: number;
  sex: BiologicalSex;
  activity_level: ActivityLevel;
  goal: FitnessGoal;
}

export interface NutritionEstimates {
  bmr: number;
  tdee: number;
  cutting_calories: number;
  maintenance_calories: number;
  bulking_calories: number;
  target_calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export interface FoodItemMacros {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  lightly_active: 1.375,
  moderately_active: 1.55,
  very_active: 1.725,
  extra_active: 1.9,
};

/**
 * Exact Mifflin-St Jeor BMR, TDEE & Macro Estimator (REQUIREMENTS.md §6.3 / AUD-007).
 * Estimates only — not medical prescriptions.
 */
export function calculateNutritionEstimates(inputs: NutritionInputs): NutritionEstimates {
  const { age, height_cm, weight_kg, sex, activity_level, goal } = inputs;
  const sexOffset = sex === 'male' ? 5 : sex === 'female' ? -161 : -78;
  const rawBmr = 10 * weight_kg + 6.25 * height_cm - 5 * age + sexOffset;
  const bmr = Math.max(0, Math.round(rawBmr));
  const tdee = Math.round(bmr * ACTIVITY_MULTIPLIERS[activity_level]);

  // Safety floor: cutting calories never drop below BMR (AUD-007)
  const cutting_calories = Math.max(bmr, tdee - 450);
  const maintenance_calories = tdee;
  const bulking_calories = tdee + 300;

  const target_calories =
    goal === 'cut'
      ? cutting_calories
      : goal === 'bulk'
      ? bulking_calories
      : maintenance_calories;

  // Protein: 2.0 g/kg capped at 40% of total calories
  const proteinByWeight = weight_kg * 2.0;
  const proteinCap = (target_calories * 0.4) / 4;
  const protein_g = Math.round(Math.min(proteinByWeight, proteinCap));

  // Fat: 25% of total calories, floored at 0.6 g/kg
  const fatByPercent = (target_calories * 0.25) / 9;
  const fatFloor = weight_kg * 0.6;
  const fat_g = Math.round(Math.max(fatByPercent, fatFloor));

  // Carbs: remaining calories / 4, floored at 0
  const remainingKcal = target_calories - protein_g * 4 - fat_g * 9;
  const carbs_g = Math.max(0, Math.round(remainingKcal / 4));

  return {
    bmr,
    tdee,
    cutting_calories,
    maintenance_calories,
    bulking_calories,
    target_calories,
    protein_g,
    carbs_g,
    fat_g,
  };
}

export function sumMacros(items: FoodItemMacros[]): FoodItemMacros {
  const totals = items.reduce(
    (acc, item) => ({
      calories: acc.calories + Number(item.calories || 0),
      protein_g: acc.protein_g + Number(item.protein_g || 0),
      carbs_g: acc.carbs_g + Number(item.carbs_g || 0),
      fat_g: acc.fat_g + Number(item.fat_g || 0),
    }),
    { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 }
  );

  return {
    calories: Math.round(totals.calories * 10) / 10,
    protein_g: Math.round(totals.protein_g * 10) / 10,
    carbs_g: Math.round(totals.carbs_g * 10) / 10,
    fat_g: Math.round(totals.fat_g * 10) / 10,
  };
}

export function computeRemainingCalories(target: number, consumed: number): number {
  return Math.round((target - consumed) * 10) / 10;
}
