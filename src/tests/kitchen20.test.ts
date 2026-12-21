import { describe, expect, it } from 'vitest';
import {
  aggregatePrepIngredients,
  calcMacrosKcal,
  detectWorkoutFuelProfile,
  estimatePrepMinutes,
  findDepletedFridgeMatches,
  getDefaultMealSlotByHour,
  getTopFrequentMealsForSlot,
  matchesRecipeFilters,
} from '../utils/kitchenEngine';
import { suggestMacroFinishers } from '../utils/macroFinisher';
import { sanitizeMealTemplate } from '../utils/security';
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

  it('estimates prep minutes from explicit prepMinutes, steps regex, overnight marker, and fallbacks', () => {
    expect(
      estimatePrepMinutes({ ...SAMPLE_MEALS[0], prepMinutes: 25 })
    ).toEqual({ minutes: 25, isOvernight: false });

    expect(
      estimatePrepMinutes({ ...SAMPLE_MEALS[0], prepMinutes: 500 })
    ).toEqual({ minutes: 240, isOvernight: false });

    expect(
      estimatePrepMinutes({
        ...SAMPLE_MEALS[0],
        steps: 'Подготовка 10 минут. Выпекать 15–20 мин.',
      })
    ).toEqual({ minutes: 30, isOvernight: false });

    expect(
      estimatePrepMinutes({
        ...SAMPLE_MEALS[0],
        name: 'Ленивая овсянка',
        steps: 'Смешать ингредиенты и убрать на ночь в холодильник.',
      })
    ).toEqual({ minutes: 10, isOvernight: true });

    expect(
      estimatePrepMinutes({
        ...SAMPLE_MEALS[0],
        name: 'Запечённая курица',
        steps: 'Поставить в духовку до готовности.',
      })
    ).toEqual({ minutes: 30, isOvernight: false });

    expect(
      estimatePrepMinutes({
        ...SAMPLE_MEALS[0],
        name: 'Гречка',
        steps: 'Отварить крупу в подсоленной воде.',
      })
    ).toEqual({ minutes: 20, isOvernight: false });

    expect(
      estimatePrepMinutes({
        ...SAMPLE_MEALS[0],
        name: 'Омлет',
        steps: 'Пожарить на сковороде.',
      })
    ).toEqual({ minutes: 15, isOvernight: false });

    expect(
      estimatePrepMinutes({
        ...SAMPLE_MEALS[0],
        name: 'Протеиновый шейк',
        steps: 'Смешать в шейкере.',
      })
    ).toEqual({ minutes: 10, isOvernight: false });
  });

  it('resolves default meal slot across all hour boundaries', () => {
    expect(getDefaultMealSlotByHour(5)).toBe('Завтрак');
    expect(getDefaultMealSlotByHour(10)).toBe('Завтрак');
    expect(getDefaultMealSlotByHour(11)).toBe('Обед');
    expect(getDefaultMealSlotByHour(15)).toBe('Обед');
    expect(getDefaultMealSlotByHour(16)).toBe('Ужин');
    expect(getDefaultMealSlotByHour(20)).toBe('Ужин');
    expect(getDefaultMealSlotByHour(21)).toBe('Перекус');
    expect(getDefaultMealSlotByHour(2)).toBe('Перекус');
    expect(getDefaultMealSlotByHour(23)).toBe('Перекус');
  });

  it('evaluates all 6 recipe quick filters, AND combinations, and empty filter sets', () => {
    const fitMeal: MealTemplate = {
      id: 'fit-1',
      category: 'Обед',
      name: 'Творог с зеленью',
      kcal: 310,
      p: 34,
      f: 6,
      c: 12,
      portionNote: '1 порция',
      ingredients: 'творог 200г',
      steps: 'Перемешать за 5 мин.',
      prepMinutes: 5,
      video: 'video_files/fit.mp4',
    };
    const heavyMeal: MealTemplate = {
      id: 'heavy-1',
      category: 'Ужин',
      name: 'Паста с говядиной',
      kcal: 580,
      p: 28,
      f: 18,
      c: 72,
      portionNote: '1 порция',
      ingredients: 'паста, говядина',
      steps: 'Отварить и запечь в духовке.',
    };

    expect(matchesRecipeFilters(fitMeal, [])).toBe(true);
    expect(matchesRecipeFilters(heavyMeal, new Set())).toBe(true);

    expect(matchesRecipeFilters(fitMeal, ['high_protein'])).toBe(true);
    expect(matchesRecipeFilters(heavyMeal, ['high_protein'])).toBe(false);

    expect(matchesRecipeFilters(fitMeal, ['low_carb'])).toBe(true);
    expect(matchesRecipeFilters(heavyMeal, ['low_carb'])).toBe(false);

    expect(matchesRecipeFilters(fitMeal, ['quick_15'])).toBe(true);
    expect(matchesRecipeFilters(heavyMeal, ['quick_15'])).toBe(false);

    expect(matchesRecipeFilters(fitMeal, ['under_350'])).toBe(true);
    expect(matchesRecipeFilters(heavyMeal, ['under_350'])).toBe(false);

    expect(matchesRecipeFilters(heavyMeal, ['over_450'])).toBe(true);
    expect(matchesRecipeFilters(fitMeal, ['over_450'])).toBe(false);

    expect(matchesRecipeFilters(fitMeal, ['with_video'])).toBe(true);
    expect(matchesRecipeFilters(heavyMeal, ['with_video'])).toBe(false);

    expect(
      matchesRecipeFilters(
        fitMeal,
        new Set(['high_protein', 'low_carb', 'quick_15', 'under_350', 'with_video'])
      )
    ).toBe(true);
    expect(
      matchesRecipeFilters(fitMeal, new Set(['high_protein', 'over_450']))
    ).toBe(false);
  });

  it('calculates kcal from macros with rounding and negative clamping', () => {
    expect(calcMacrosKcal(30, 10, 40)).toBe(370);
    expect(calcMacrosKcal(24.4, 8.2, 31.1)).toBe(296);
    expect(calcMacrosKcal(-15, -5, 20)).toBe(80);
    expect(calcMacrosKcal(-10, -10, -10)).toBe(0);
  });

  it('sanitizes legacy and modern MealTemplate records with prepMinutes clamping and float uid preservation', () => {
    const legacy = sanitizeMealTemplate({
      id: 'legacy-1',
      category: 'Завтрак',
      name: 'Гречка с яйцом',
      kcal: 380,
      p: 20,
      f: 12,
      c: 45,
      portionNote: '1 порция',
      ingredients: 'гречка 80г, яйца 2 шт',
      steps: 'Сварить гречку.',
    });
    expect(legacy).not.toBeNull();
    expect(legacy?.prepMinutes).toBeUndefined();
    expect('prepMinutes' in (legacy ?? {})).toBe(false);

    const withPrep = sanitizeMealTemplate({
      id: 'modern-1',
      category: 'Обед',
      name: 'Салат с тунцом',
      kcal: 290,
      p: 32,
      f: 8,
      c: 14,
      portionNote: '1 порция',
      prepMinutes: 15,
      uid: 1710000000000.1234,
    });
    expect(withPrep?.prepMinutes).toBe(15);
    expect(withPrep?.uid).toBe(1710000000000.1234);

    const clampedHigh = sanitizeMealTemplate({
      name: 'Медленный томлёный ростбиф',
      prepMinutes: 999,
    });
    expect(clampedHigh?.prepMinutes).toBe(240);

    const clampedLow = sanitizeMealTemplate({
      name: 'Быстрый перекус',
      prepMinutes: 0.4,
    });
    expect(clampedLow?.prepMinutes).toBe(1);

    const nonPositive = sanitizeMealTemplate({
      name: 'Без времени',
      prepMinutes: -5,
    });
    expect(nonPositive?.prepMinutes).toBeUndefined();
  });
});
