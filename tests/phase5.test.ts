import { describe, expect, it } from 'vitest';
import {
  calculateNutritionEstimates,
  computeRemainingCalories,
  sumMacros,
} from '../src/lib/nutritionEngine';

describe('Phase 5 — Mifflin-St Jeor Nutrition Engine (AUD-007)', () => {
  it('computes exact Mifflin-St Jeor BMR and TDEE for male, female, and unspecified', () => {
    const male = calculateNutritionEstimates({
      age: 25,
      height_cm: 180,
      weight_kg: 80,
      sex: 'male',
      activity_level: 'moderately_active',
      goal: 'maintain',
    });
    // 10*80 + 6.25*180 - 5*25 + 5 = 800 + 1125 - 125 + 5 = 1805
    expect(male.bmr).toBe(1805);
    expect(male.tdee).toBe(Math.round(1805 * 1.55));
    expect(male.target_calories).toBe(male.tdee);

    const female = calculateNutritionEstimates({
      age: 25,
      height_cm: 165,
      weight_kg: 60,
      sex: 'female',
      activity_level: 'sedentary',
      goal: 'cut',
    });
    // 600 + 1031.25 - 125 - 161 = 1345.25 -> 1345
    expect(female.bmr).toBe(1345);
    // Sedentary TDEE = round(1345 * 1.2) = 1614; TDEE - 450 = 1164 < BMR -> safety floor = BMR (1345)
    expect(female.cutting_calories).toBe(1345);
    expect(female.target_calories).toBe(1345);
  });

  it('applies bulk +300 kcal and enforces non-negative carbs and macro bounds', () => {
    const bulk = calculateNutritionEstimates({
      age: 30,
      height_cm: 175,
      weight_kg: 75,
      sex: 'unspecified',
      activity_level: 'very_active',
      goal: 'bulk',
    });
    expect(bulk.bulking_calories).toBe(bulk.tdee + 300);
    expect(bulk.protein_g).toBeGreaterThan(0);
    expect(bulk.fat_g).toBeGreaterThanOrEqual(Math.round(75 * 0.6));
    expect(bulk.carbs_g).toBeGreaterThanOrEqual(0);
  });

  it('sums daily food macros and computes remaining calories accurately', () => {
    const totals = sumMacros([
      { calories: 450, protein_g: 40, carbs_g: 45, fat_g: 10 },
      { calories: 620.5, protein_g: 50.5, carbs_g: 60, fat_g: 18 },
    ]);
    expect(totals).toEqual({
      calories: 1070.5,
      protein_g: 90.5,
      carbs_g: 105,
      fat_g: 28,
    });
    expect(computeRemainingCalories(2200, totals.calories)).toBe(1129.5);
  });
});
