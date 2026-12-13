import { describe, expect, it } from 'vitest';
import {
  aggregatePrepIngredients,
  detectWorkoutFuelProfile,
  findDepletedFridgeMatches,
  getTopFrequentMealsForSlot,
} from '../utils/kitchenEngine';
import { suggestMacroFinishers } from '../utils/macroFinisher';
import type { MealTemplate, NutritionDayRecord } from '../types';

const SAMPLE_MEALS: MealTemplate[] = [
  {
    id: 'm1',
    category: 'Завтрак',
    name: 'Овсянка с яйцами',
    kcal: 420,
    p: 24,
    f: 14,
    c: 48,
    portionNote: '1 порция',
    ingredients: 'овсянка 60г, яйца 3 шт, банан 100г',
    steps: 'Сварить овсянку. Пожарить яйца.',
  },
  {
    id: 'm2',
    category: 'Обед',
    name: 'Куриная грудка с рисом',
    kcal: 540,
    p: 48,
    f: 8,
    c: 65,
    portionNote: '1 порция',
    ingredients: 'куриная грудка 200г, рис 100г, брокколи 150г',
    steps: 'Отварить рис. Обжарить грудку.',
  },
];

describe('Kitchen 2.0 Engine', () => {
  it('boosts carbs on heavy lower-body workout days and lowers carbs on rest days', () => {
    const legDay = detectWorkoutFuelProfile(
      'День ног',
      ['Присед со штангой', 'Румынская тяга'],
      2500,
      160,
      'maintain'
    );
    const restDay = detectWorkoutFuelProfile('Отдых', [], 2500, 160, 'maintain');

    expect(legDay.focus).toBe('heavy-lower');
    expect(legDay.carbDeltaPct).toBeGreaterThan(10);
    expect(legDay.targetCarbs).toBeGreaterThan(restDay.targetCarbs);
    expect(legDay.preWorkoutCarbs).toBeGreaterThan(restDay.preWorkoutCarbs);
    expect(restDay.focus).toBe('rest');
    expect(restDay.carbDeltaPct).toBeLessThan(0);
  });

  it('aggregates 3-day meal prep ingredients and subtracts items already in Fridge', () => {
    const summary = aggregatePrepIngredients(['m1', 'm2'], 3, SAMPLE_MEALS, ['курин', 'яйц']);
    expect(summary.inFridge.some((x) => x.toLowerCase().includes('курин'))).toBe(true);
    expect(summary.inFridge.some((x) => x.toLowerCase().includes('яйц'))).toBe(true);
    expect(summary.missing.some((x) => x.toLowerCase().includes('рис'))).toBe(true);
    expect(summary.missing.some((x) => x.includes('×3'))).toBe(true);
  });

  it('returns top frequent meals for a slot from history', () => {
    const history: NutritionDayRecord[] = [
      {
        date: '2026-12-10',
        bodyweight: 78,
        dayType: 'workout',
        kcal: 420,
        p: 24,
        f: 14,
        c: 48,
        waterMl: 2000,
        entries: [SAMPLE_MEALS[0]],
        updatedAt: '2026-12-10T10:00:00.000Z',
      },
      {
        date: '2026-12-11',
        bodyweight: 78,
        dayType: 'workout',
        kcal: 420,
        p: 24,
        f: 14,
        c: 48,
        waterMl: 2000,
        entries: [SAMPLE_MEALS[0]],
        updatedAt: '2026-12-11T10:00:00.000Z',
      },
    ];
    const top = getTopFrequentMealsForSlot('Завтрак', history, SAMPLE_MEALS);
    expect(top.length).toBeGreaterThan(0);
    expect(top[0].name).toBe('Овсянка с яйцами');
  });

  it('detects depleted fridge staples matching a logged meal', () => {
    const matched = findDepletedFridgeMatches(SAMPLE_MEALS[1], ['курин', 'творог']);
    expect(matched).toEqual(['курин']);
  });

  it('prioritizes fridge combos in Macro Finisher 2.0', () => {
    const opts = suggestMacroFinishers(32, 300, SAMPLE_MEALS, ['творог', 'курин']);
    expect(opts.length).toBe(3);
    expect(opts.some((o) => o.fromFridge)).toBe(true);
  });
});
