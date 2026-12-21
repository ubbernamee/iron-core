import { MealTemplate, NutritionDayRecord, SeasonPhase } from '../types';
import { getMealSlot, type MealSlot } from './appHelpers';

export type WorkoutFuelFocus = 'heavy-lower' | 'upper' | 'full-body' | 'rest';

export interface WorkoutFuelProfile {
  focus: WorkoutFuelFocus;
  label: string;
  carbDeltaPct: number;
  fatDeltaPct: number;
  adjustedKcal: number;
  targetCarbs: number;
  targetFats: number;
  preWorkoutCarbs: number;
  preWorkoutProtein: number;
  postWorkoutCarbs: number;
  postWorkoutProtein: number;
}

const LOWER_KEYWORDS = ['присед', 'станов', 'ног', 'ягодиц', 'румын', 'выпад', 'квадрицепс', 'бедр', 'squat', 'deadlift'];
const UPPER_KEYWORDS = ['жим', 'тяга', 'спин', 'груд', 'плеч', 'бицепс', 'трицепс', 'подтяг', 'брусь', 'bench', 'row'];

/**
 * Detects today's workout focus from day title & exercise names, then computes
 * auto-carb cycling macros and Pre/Post-Workout fuel windows.
 */
export function detectWorkoutFuelProfile(
  dayTitle: string,
  exerciseNames: string[],
  baseKcal: number,
  baseProtein: number,
  seasonPhase: SeasonPhase
): WorkoutFuelProfile {
  const combined = `${dayTitle} ${exerciseNames.join(' ')}`.toLowerCase();
  const hasLower = LOWER_KEYWORDS.some((kw) => combined.includes(kw));
  // Strip lower-body deadlift/RDL phrases so "румынская тяга" / "становая тяга" don't falsely trigger upper-body "тяга"
  const upperCheckText = combined
    .replace(/румынск[а-я]*\s+тяг[а-я]*/g, '')
    .replace(/станов[а-я]*\s+тяг[а-я]*/g, '')
    .replace(/мертв[а-я]*\s+тяг[а-я]*/g, '');
  const hasUpper = UPPER_KEYWORDS.some((kw) => upperCheckText.includes(kw));

  let focus: WorkoutFuelFocus = 'rest';
  if (exerciseNames.length === 0) {
    focus = 'rest';
  } else if (hasLower && hasUpper) {
    focus = 'full-body';
  } else if (hasLower) {
    focus = 'heavy-lower';
  } else if (hasUpper) {
    focus = 'upper';
  }

  let carbDeltaPct = 0;
  let fatDeltaPct = 0;
  let label = 'День отдыха';

  if (focus === 'heavy-lower') {
    carbDeltaPct = seasonPhase === 'cut' ? 12 : 18;
    fatDeltaPct = -8;
    label = 'Тяжёлые ноги / база';
  } else if (focus === 'full-body') {
    carbDeltaPct = seasonPhase === 'cut' ? 8 : 12;
    fatDeltaPct = -5;
    label = 'Full Body';
  } else if (focus === 'upper') {
    carbDeltaPct = seasonPhase === 'cut' ? 5 : 8;
    fatDeltaPct = 0;
    label = 'Верх тела';
  } else {
    carbDeltaPct = seasonPhase === 'bulk' ? -6 : -12;
    fatDeltaPct = 10;
    label = 'Восстановление';
  }

  const baseProtKcal = baseProtein * 4;
  const remainingKcal = Math.max(400, baseKcal - baseProtKcal);
  const baseFatKcal = remainingKcal * 0.34;
  const baseCarbKcal = remainingKcal * 0.66;

  const targetFats = Math.max(35, Math.round((baseFatKcal * (1 + fatDeltaPct / 100)) / 9));
  const targetCarbs = Math.max(60, Math.round((baseCarbKcal * (1 + carbDeltaPct / 100)) / 4));
  const adjustedKcal = Math.round(baseProtein * 4 + targetFats * 9 + targetCarbs * 4);

  const preShare = focus === 'heavy-lower' ? 0.28 : focus === 'rest' ? 0.15 : 0.24;
  const postShare = focus === 'heavy-lower' ? 0.30 : focus === 'rest' ? 0.15 : 0.25;

  return {
    focus,
    label,
    carbDeltaPct,
    fatDeltaPct,
    adjustedKcal,
    targetCarbs,
    targetFats,
    preWorkoutCarbs: Math.round(targetCarbs * preShare),
    preWorkoutProtein: Math.round(Math.min(45, Math.max(20, baseProtein * 0.22))),
    postWorkoutCarbs: Math.round(targetCarbs * postShare),
    postWorkoutProtein: Math.round(Math.min(50, Math.max(25, baseProtein * 0.28))),
  };
}

export interface PrepIngredientsSummary {
  missing: string[];
  inFridge: string[];
}

/**
 * Aggregates ingredients for a multi-day meal prep batch (e.g. 2 or 3 days),
 * scales numeric gram/piece amounts where possible, and separates what is already in Fridge ("База").
 */
export function aggregatePrepIngredients(
  mealIds: string[],
  prepDays: number,
  mealTemplates: MealTemplate[],
  selectedFridgeItems: string[]
): PrepIngredientsSummary {
  const days = Math.max(1, Math.min(7, Math.round(prepDays)));
  const counts = new Map<string, number>();

  for (const id of mealIds) {
    const m = mealTemplates.find((x) => x.id === id);
    if (!m || !m.ingredients) continue;
    const parts = m.ingredients
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);
    for (const part of parts) {
      const key = part.toLowerCase();
      counts.set(key, (counts.get(key) || 0) + days);
    }
  }

  const normalizedFridge = selectedFridgeItems.map((f) => f.toLowerCase());
  const missing: string[] = [];
  const inFridge: string[] = [];

  for (const [rawLower, mult] of counts.entries()) {
    const label = rawLower.charAt(0).toUpperCase() + rawLower.slice(1);
    const formatted = mult > 1 ? `${label} ×${mult}` : label;
    const hasInFridge = normalizedFridge.some((fk) => fk.length >= 3 && rawLower.includes(fk));
    if (hasInFridge) {
      inFridge.push(formatted);
    } else {
      missing.push(formatted);
    }
  }

  return { missing, inFridge };
}

/**
 * Returns top 3 most frequently logged meals for a given meal slot across history,
 * falling back to matching mealTemplates if history is sparse.
 */
export function getTopFrequentMealsForSlot(
  slot: MealSlot,
  nutritionDays: NutritionDayRecord[],
  mealTemplates: MealTemplate[]
): MealTemplate[] {
  const freq = new Map<string, { count: number; meal: MealTemplate }>();

  for (const day of nutritionDays) {
    for (const entry of day.entries || []) {
      if (getMealSlot(entry.category) !== slot) continue;
      const key = entry.name.trim().toLowerCase();
      const prev = freq.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        freq.set(key, { count: 1, meal: entry });
      }
    }
  }

  const sorted = Array.from(freq.values())
    .sort((a, b) => b.count - a.count)
    .map((x) => x.meal)
    .slice(0, 3);

  if (sorted.length < 3) {
    const seen = new Set(sorted.map((m) => m.name.trim().toLowerCase()));
    for (const tpl of mealTemplates) {
      if (sorted.length >= 3) break;
      if (getMealSlot(tpl.category) !== slot) continue;
      const k = tpl.name.trim().toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        sorted.push(tpl);
      }
    }
  }

  return sorted;
}

/**
 * Finds fridge staple IDs from selectedFridgeItems that match a newly logged meal's name or ingredients.
 */
export function findDepletedFridgeMatches(
  meal: MealTemplate,
  selectedFridgeItems: string[]
): string[] {
  const hay = `${meal.name} ${meal.ingredients || ''}`.toLowerCase();
  return selectedFridgeItems.filter((fid) => fid.length >= 3 && hay.includes(fid.toLowerCase()));
}

/**
 * Picks the natural default meal slot for the given hour of day (0-23).
 * 05-10 -> Завтрак, 11-15 -> Обед, 16-20 -> Ужин, otherwise Перекус.
 */
export function getDefaultMealSlotByHour(hour?: number): MealSlot {
  const h = typeof hour === 'number' && Number.isFinite(hour) ? ((Math.floor(hour) % 24) + 24) % 24 : new Date().getHours();
  if (h >= 5 && h <= 10) return 'Завтрак';
  if (h >= 11 && h <= 15) return 'Обед';
  if (h >= 16 && h <= 20) return 'Ужин';
  return 'Перекус';
}

/**
 * Calculates total kcal from protein, fat and carb grams (4 / 9 / 4 rule).
 */
export function calcMacrosKcal(p: number, f: number, c: number): number {
  const sp = Number.isFinite(p) ? Math.max(0, p) : 0;
  const sf = Number.isFinite(f) ? Math.max(0, f) : 0;
  const sc = Number.isFinite(c) ? Math.max(0, c) : 0;
  return Math.round(sp * 4 + sf * 9 + sc * 4);
}

/**
 * Estimates preparation time in minutes from explicit `prepMinutes` or Russian `steps` text,
 * also detecting overnight refrigeration recipes.
 */
export function estimatePrepMinutes(meal: MealTemplate): { minutes: number; isOvernight: boolean } {
  const steps = meal.steps || '';
  const isOvernight = /на\s+ночь|в\s+холодильник\s+на\s+\d+\s*ч|overnight/i.test(steps);

  if (typeof meal.prepMinutes === 'number' && Number.isFinite(meal.prepMinutes) && meal.prepMinutes > 0) {
    return { minutes: Math.max(1, Math.min(240, Math.round(meal.prepMinutes))), isOvernight };
  }

  const minRegex = /(\d+)(?:\s*[–-]\s*(\d+))?\s*мин(?:ут[ыа]?)?/gi;
  let totalMinutes = 0;
  let match: RegExpExecArray | null;
  while ((match = minRegex.exec(steps)) !== null) {
    const first = parseInt(match[1], 10);
    const second = match[2] ? parseInt(match[2], 10) : first;
    const picked = Math.max(first, second);
    if (picked >= 1 && picked <= 180) {
      totalMinutes += picked;
    }
  }

  if (totalMinutes > 0) {
    return { minutes: Math.max(3, Math.min(180, totalMinutes)), isOvernight };
  }

  if (isOvernight) {
    return { minutes: 10, isOvernight: true };
  }

  const lower = `${meal.name} ${steps}`.toLowerCase();
  if (/духовк|запек|выпек/.test(lower)) return { minutes: 30, isOvernight: false };
  if (/отвар|сварит|варит|тушит/.test(lower)) return { minutes: 20, isOvernight: false };
  if (/обжар|пожар|жарит/.test(lower)) return { minutes: 15, isOvernight: false };
  return { minutes: 10, isOvernight: false };
}

export type RecipeQuickFilterId =
  | 'high_protein'
  | 'low_carb'
  | 'quick_15'
  | 'under_350'
  | 'over_450'
  | 'with_video';

/**
 * Evaluates whether a meal matches all active quick filters (AND semantics).
 */
export function matchesRecipeFilters(
  meal: MealTemplate,
  activeFilters: ReadonlySet<RecipeQuickFilterId> | readonly RecipeQuickFilterId[]
): boolean {
  const filters = Array.isArray(activeFilters) ? activeFilters : Array.from(activeFilters);
  if (filters.length === 0) return true;

  for (const f of filters) {
    if (f === 'high_protein' && meal.p < 30) return false;
    if (f === 'low_carb' && meal.c > 25) return false;
    if (f === 'quick_15' && estimatePrepMinutes(meal).minutes > 15) return false;
    if (f === 'under_350' && meal.kcal > 350) return false;
    if (f === 'over_450' && meal.kcal < 450) return false;
    if (f === 'with_video' && !(meal.video && meal.video.trim())) return false;
  }
  return true;
}
