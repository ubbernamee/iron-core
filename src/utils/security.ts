import { FullBackupPayload, MealTemplate, TrainingProgram } from '../types';
import { BlockOverride, DayOverride, ExtraWorkoutItem, UserProfile } from './appHelpers';

const DANGEROUS_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_JSON_DEPTH = 24;

/**
 * Recursively strips prototype-pollution keys (__proto__, constructor, prototype)
 * and rejects excessively deep object graphs (DoS protection).
 */
export function stripDangerousKeys<T>(input: T, depth = 0): T {
  if (depth > MAX_JSON_DEPTH) {
    throw new Error('Превышена допустимая глубина структуры данных');
  }
  if (Array.isArray(input)) {
    return input.map((item) => stripDangerousKeys(item, depth + 1)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const clean: Record<string, unknown> = Object.create(null);
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (DANGEROUS_OBJECT_KEYS.has(k)) continue;
      clean[k] = stripDangerousKeys(v, depth + 1);
    }
    return { ...clean } as T;
  }
  return input;
}

export function safeJsonParse<T = unknown>(rawText: string, maxBytes = 2_097_152): T {
  if (typeof rawText !== 'string' || rawText.length > maxBytes) {
    throw new Error('JSON превышает допустимый размер');
  }
  const parsed = JSON.parse(rawText, (key, value) => {
    if (DANGEROUS_OBJECT_KEYS.has(key)) return undefined;
    return value;
  });
  return stripDangerousKeys(parsed) as T;
}

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function sanitizePlainText(input: unknown, maxLength = 120): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(CONTROL_CHARS_RE, '')
    .replace(/<(script|style|iframe|object|embed|svg|math)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/?[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLength);
}

export function sanitizeMultilineText(input: unknown, maxLength = 12000): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(CONTROL_CHARS_RE, '')
    .replace(/<\/?script[^>]*>/gi, '')
    .replace(/<\/?[^>]+>/g, '')
    .slice(0, maxLength)
    .trim();
}

export function normalizeRoomOrSyncCode(raw: unknown, minLen = 4, maxLen = 48): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, maxLen);
  return cleaned.length >= minLen ? cleaned : '';
}

export function generateSecureSyncCode(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let token = '';
  for (let i = 0; i < bytes.length; i++) {
    token += alphabet[bytes[i] % alphabet.length];
  }
  return `iron-${token.slice(0, 6)}-${token.slice(6, 12)}`;
}

export function clampFiniteNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
  allowDecimals = true
): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  const clamped = Math.max(min, Math.min(max, num));
  return allowDecimals ? Math.round(clamped * 100) / 100 : Math.round(clamped);
}

export function sanitizeUserProfile(raw: unknown, fallbackSyncCode: string): UserProfile {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const allowedColors = new Set(['sky', 'emerald', 'rose', 'violet', 'amber', 'slate']);
  const rawColor = typeof obj.avatarColor === 'string' ? obj.avatarColor : 'sky';
  const safeSync = normalizeRoomOrSyncCode(obj.syncCode, 6, 64) || fallbackSyncCode;

  const rawAvatar =
    typeof obj.avatarDataUrl === 'string' &&
    /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(obj.avatarDataUrl) &&
    obj.avatarDataUrl.length <= 240_000
      ? obj.avatarDataUrl
      : undefined;

  return {
    name: sanitizePlainText(obj.name, 32) || 'Атлет',
    gender: obj.gender === 'female' ? 'female' : 'male',
    avatarColor: allowedColors.has(rawColor) ? rawColor : 'sky',
    avatarDataUrl: rawAvatar,
    syncCode: safeSync,
    onboarded: Boolean(obj.onboarded),
  };
}

export function sanitizeSafeHttpUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function sanitizeSafeMediaUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // Allow safe relative local asset paths (e.g. "video_files/IMG_0676.MP4" or "/video_files/...")
  if (
    !trimmed.startsWith('//') &&
    !trimmed.includes('..') &&
    !trimmed.includes('\\') &&
    /^(?:\/)?[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9._-]+)+$/.test(trimmed)
  ) {
    return trimmed;
  }
  return sanitizeSafeHttpUrl(trimmed);
}

export function sanitizeMealTemplate(raw: unknown): MealTemplate | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = sanitizePlainText(obj.name, 80);
  if (!name) return null;

  const prepMinutes =
    typeof obj.prepMinutes === 'number' && Number.isFinite(obj.prepMinutes) && obj.prepMinutes > 0
      ? Math.max(1, Math.min(240, Math.round(obj.prepMinutes)))
      : undefined;

  return {
    id: sanitizePlainText(obj.id, 64) || `meal-${Date.now()}`,
    category: sanitizePlainText(obj.category, 32) || 'Обед',
    name,
    kcal: clampFiniteNumber(obj.kcal, 0, 5000, 0, false),
    p: clampFiniteNumber(obj.p, 0, 400, 0, true),
    f: clampFiniteNumber(obj.f, 0, 400, 0, true),
    c: clampFiniteNumber(obj.c, 0, 600, 0, true),
    portionNote: sanitizePlainText(obj.portionNote, 120),
    video: sanitizeSafeMediaUrl(obj.video),
    ingredients: sanitizeMultilineText(obj.ingredients, 1500),
    steps: sanitizeMultilineText(obj.steps, 4000),
    ...(prepMinutes !== undefined ? { prepMinutes } : {}),
    uid: typeof obj.uid === 'number' && Number.isFinite(obj.uid) && obj.uid > 0 ? obj.uid : undefined,
  };
}

function sanitizeExtraWorkoutItem(raw: unknown): ExtraWorkoutItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = sanitizePlainText(obj.name, 80);
  if (!name) return null;
  const weightKg =
    obj.weightKg === null || obj.weightKg === undefined || obj.weightKg === ''
      ? null
      : clampFiniteNumber(obj.weightKg, 0, 600, 0, true);

  return {
    id: sanitizePlainText(obj.id, 64) || `extra-${Date.now()}`,
    name,
    note: sanitizePlainText(obj.note, 120),
    weightKg,
    reps: clampFiniteNumber(obj.reps, 1, 200, 8, false),
    sets: clampFiniteNumber(obj.sets, 1, 30, 3, false),
  };
}

function sanitizeDayOverrides(raw: unknown): Record<string, DayOverride> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, DayOverride> = {};
  const entries = Object.entries(raw as Record<string, unknown>).slice(0, 200);

  for (const [key, val] of entries) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    const safeKey = sanitizePlainText(key, 80);
    if (!safeKey || !val || typeof val !== 'object') continue;
    const obj = val as Record<string, unknown>;
    const cleanDay: DayOverride = {};

    if (obj.items && typeof obj.items === 'object' && !Array.isArray(obj.items)) {
      cleanDay.items = {};
      for (const [idxStr, itemVal] of Object.entries(obj.items as Record<string, unknown>).slice(0, 40)) {
        const idx = Number(idxStr);
        if (!Number.isInteger(idx) || idx < 0 || idx > 50 || !itemVal || typeof itemVal !== 'object') continue;
        const itemObj = itemVal as Record<string, unknown>;
        const cleanBlocks: Record<number, BlockOverride> = {};
        if (itemObj.blocks && typeof itemObj.blocks === 'object') {
          for (const [bIdxStr, bVal] of Object.entries(itemObj.blocks as Record<string, unknown>).slice(0, 20)) {
            const bIdx = Number(bIdxStr);
            if (!Number.isInteger(bIdx) || bIdx < 0 || bIdx > 20 || !bVal || typeof bVal !== 'object') continue;
            const bObj = bVal as Record<string, unknown>;
            cleanBlocks[bIdx] = {
              weightKg:
                bObj.weightKg === null || bObj.weightKg === undefined
                  ? bObj.weightKg === null
                    ? null
                    : undefined
                  : clampFiniteNumber(bObj.weightKg, 0, 600, 0, true),
              reps: bObj.reps !== undefined ? clampFiniteNumber(bObj.reps, 1, 200, 8, false) : undefined,
              sets: bObj.sets !== undefined ? clampFiniteNumber(bObj.sets, 1, 30, 3, false) : undefined,
            };
          }
        }
        cleanDay.items[idx] = {
          name: itemObj.name !== undefined ? sanitizePlainText(itemObj.name, 80) : undefined,
          note: itemObj.note !== undefined ? sanitizePlainText(itemObj.note, 120) : undefined,
          blocks: cleanBlocks,
        };
      }
    }

    if (Array.isArray(obj.extraItems)) {
      cleanDay.extraItems = obj.extraItems
        .slice(0, 30)
        .map(sanitizeExtraWorkoutItem)
        .filter((x): x is ExtraWorkoutItem => x !== null);
    }

    result[safeKey] = cleanDay;
  }

  return result;
}

function sanitizeTrainingProgram(raw: unknown): TrainingProgram | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const title = sanitizePlainText(obj.title, 60);
  if (!title || !Array.isArray(obj.weeks)) return null;

  const weeks = obj.weeks.slice(0, 24).map((w, wIdx) => {
    const wObj = (w && typeof w === 'object' ? w : {}) as Record<string, unknown>;
    const daysRaw = Array.isArray(wObj.days) ? wObj.days.slice(0, 14) : [];
    const days = daysRaw.map((d, dIdx) => {
      const dObj = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>;
      const itemsRaw = Array.isArray(dObj.items) ? dObj.items.slice(0, 30) : [];
      const items = itemsRaw
        .map((it) => {
          if (!it || typeof it !== 'object') return null;
          const itObj = it as Record<string, unknown>;
          const name = sanitizePlainText(itObj.name, 80);
          if (!name) return null;
          const blocksRaw = Array.isArray(itObj.blocks) ? itObj.blocks.slice(0, 12) : [];
          const blocks = blocksRaw.map((b) => {
            const bObj = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
            return {
              pct: clampFiniteNumber(bObj.pct, 0, 130, 0, true),
              reps: clampFiniteNumber(bObj.reps, 1, 200, 8, false),
              sets: clampFiniteNumber(bObj.sets, 1, 30, 3, false),
            };
          });
          if (blocks.length === 0) return null;
          return {
            name,
            exId: typeof itObj.exId === 'string' ? sanitizePlainText(itObj.exId, 32) : null,
            blocks,
            isBase: Boolean(itObj.isBase),
            note: sanitizePlainText(itObj.note, 120),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      return {
        day: sanitizePlainText(dObj.day, 20) || `День ${dIdx + 1}`,
        title: sanitizePlainText(dObj.title, 80) || `Тренировка ${dIdx + 1}`,
        warmup: Array.isArray(dObj.warmup)
          ? dObj.warmup.slice(0, 12).map((x) => sanitizePlainText(x, 120)).filter(Boolean)
          : undefined,
        items,
      };
    });

    return {
      week: clampFiniteNumber(wObj.week, 1, 52, wIdx + 1, false),
      title: sanitizePlainText(wObj.title, 60) || `${wIdx + 1} НЕДЕЛЯ`,
      days,
    };
  });

  return {
    id: sanitizePlainText(obj.id, 64) || `prog-${Date.now()}`,
    title,
    badge: sanitizePlainText(obj.badge, 16) || 'CUSTOM',
    description: sanitizePlainText(obj.description, 240),
    isBuiltIn: Boolean(obj.isBuiltIn),
    weeks,
  };
}

export function sanitizeBackupPayload(
  raw: unknown,
  currentSyncCode: string
): Partial<FullBackupPayload> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Некорректная структура JSON-бэкапа');
  }
  const src = stripDangerousKeys(raw as Record<string, unknown>);
  const clean: Partial<FullBackupPayload> = {};

  if (Array.isArray(src.programs)) {
    clean.programs = src.programs
      .slice(0, 40)
      .map(sanitizeTrainingProgram)
      .filter((p): p is TrainingProgram => p !== null);
  }

  if (typeof src.activeProgramId === 'string') {
    clean.activeProgramId = sanitizePlainText(src.activeProgramId, 64);
  }

  if (src.programPositions && typeof src.programPositions === 'object' && !Array.isArray(src.programPositions)) {
    const posMap: Record<string, { week: number; dayIdx: number }> = {};
    for (const [k, v] of Object.entries(src.programPositions as Record<string, unknown>).slice(0, 50)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (!v || typeof v !== 'object') continue;
      const pv = v as Record<string, unknown>;
      posMap[sanitizePlainText(k, 64)] = {
        week: clampFiniteNumber(pv.week, 1, 52, 1, false),
        dayIdx: clampFiniteNumber(pv.dayIdx, 0, 13, 0, false),
      };
    }
    clean.programPositions = posMap;
  }

  if (Array.isArray(src.exercises)) {
    clean.exercises = src.exercises.slice(0, 20).map((ex) => {
      const eObj = (ex && typeof ex === 'object' ? ex : {}) as Record<string, unknown>;
      return {
        id: sanitizePlainText(eObj.id, 32) || 'bench',
        name: sanitizePlainText(eObj.name, 60) || 'Упражнение',
        shortName: sanitizePlainText(eObj.shortName, 24) || 'Упр',
        aliases: Array.isArray(eObj.aliases)
          ? eObj.aliases.slice(0, 20).map((a) => sanitizePlainText(a, 40)).filter(Boolean)
          : [],
        oneRepMax: clampFiniteNumber(eObj.oneRepMax, 10, 600, 100, true),
        barbellWeight: clampFiniteNumber(eObj.barbellWeight, 0, 50, 20, true),
        step: clampFiniteNumber(eObj.step, 0.5, 10, 2.5, true),
        history: Array.isArray(eObj.history)
          ? eObj.history.slice(-120).map((h) => {
              const hObj = (h && typeof h === 'object' ? h : {}) as Record<string, unknown>;
              return {
                date: sanitizePlainText(hObj.date, 20) || new Date().toISOString().slice(0, 10),
                weight: clampFiniteNumber(hObj.weight, 10, 600, 100, true),
              };
            })
          : [],
      };
    });
  }

  if (src.completedSets && typeof src.completedSets === 'object' && !Array.isArray(src.completedSets)) {
    const setsMap: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(src.completedSets as Record<string, unknown>).slice(0, 5000)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (typeof v === 'boolean') {
        setsMap[sanitizePlainText(k, 100)] = v;
      }
    }
    clean.completedSets = setsMap;
  }

  if (Array.isArray(src.mealTemplates)) {
    clean.mealTemplates = src.mealTemplates
      .slice(0, 150)
      .map(sanitizeMealTemplate)
      .filter((m): m is MealTemplate => m !== null);
  }

  if (src.nutritionLog && typeof src.nutritionLog === 'object' && !Array.isArray(src.nutritionLog)) {
    const nObj = src.nutritionLog as Record<string, unknown>;
    clean.nutritionLog = {
      bodyweight: clampFiniteNumber(nObj.bodyweight, 30, 300, 78, true),
      dayType: nObj.dayType === 'rest' ? 'rest' : 'workout',
      entries: Array.isArray(nObj.entries)
        ? nObj.entries
            .slice(0, 80)
            .map(sanitizeMealTemplate)
            .filter((m): m is MealTemplate => m !== null)
        : [],
    };
  }

  if (Array.isArray(src.shoppingList)) {
    clean.shoppingList = src.shoppingList
      .slice(0, 150)
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const iObj = item as Record<string, unknown>;
        const text = sanitizePlainText(iObj.text, 120);
        if (!text) return null;
        return {
          id: sanitizePlainText(iObj.id, 64) || `shop-${Date.now()}`,
          text,
          recipeName: iObj.recipeName ? sanitizePlainText(iObj.recipeName, 80) : undefined,
          done: Boolean(iObj.done),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }

  if (src.iosSettings && typeof src.iosSettings === 'object' && !Array.isArray(src.iosSettings)) {
    const sObj = src.iosSettings as Record<string, unknown>;
    clean.iosSettings = {
      hapticsEnabled: Boolean(sObj.hapticsEnabled ?? true),
      wakeLockEnabled: Boolean(sObj.wakeLockEnabled ?? true),
      shortcutsIslandEnabled: Boolean(sObj.shortcutsIslandEnabled ?? true),
      shortcutName: sanitizePlainText(sObj.shortcutName, 48) || 'IRON CORE',
      soundEffectsEnabled: Boolean(sObj.soundEffectsEnabled ?? true),
    };
  }

  if (src.dayOverrides) {
    clean.dayOverrides = sanitizeDayOverrides(src.dayOverrides);
  }

  if (src.weightMemory && typeof src.weightMemory === 'object' && !Array.isArray(src.weightMemory)) {
    const wm: Record<string, number> = {};
    for (const [k, v] of Object.entries(src.weightMemory as Record<string, unknown>).slice(0, 300)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      const safeKey = sanitizePlainText(k, 80);
      if (safeKey) wm[safeKey] = clampFiniteNumber(v, 0, 600, 0, true);
    }
    clean.weightMemory = wm;
  }

  if (Array.isArray(src.freestyleItems)) {
    clean.freestyleItems = src.freestyleItems
      .slice(0, 40)
      .map(sanitizeExtraWorkoutItem)
      .filter((x): x is ExtraWorkoutItem => x !== null);
  }

  if (typeof src.isFreestyleMode === 'boolean') {
    clean.isFreestyleMode = src.isFreestyleMode;
  }

  if (src.userProfile) {
    clean.userProfile = sanitizeUserProfile(src.userProfile, currentSyncCode);
  }

  if (Array.isArray(src.favoriteRecipes)) {
    clean.favoriteRecipes = src.favoriteRecipes
      .slice(0, 200)
      .map((id) => sanitizePlainText(id, 64))
      .filter(Boolean);
  }

  if (typeof src.waterMl === 'number') {
    clean.waterMl = clampFiniteNumber(src.waterMl, 0, 15000, 0, false);
  }

  if (src.supplementsDone && typeof src.supplementsDone === 'object' && !Array.isArray(src.supplementsDone)) {
    const supps: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(src.supplementsDone as Record<string, unknown>).slice(0, 30)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      supps[sanitizePlainText(k, 32)] = Boolean(v);
    }
    clean.supplementsDone = supps;
  }

  if (src.visualTheme === 'graphite' || src.visualTheme === 'luma-light' || src.visualTheme === 'ios-dark' || src.visualTheme === 'titanium' || src.visualTheme === 'rose-quartz' || src.visualTheme === 'lilac-velvet') {
    clean.visualTheme = src.visualTheme;
  }

  if (
    src.accentPreset === 'mono' ||
    src.accentPreset === 'orange' ||
    src.accentPreset === 'lime' ||
    src.accentPreset === 'blue' ||
    src.accentPreset === 'green' ||
    src.accentPreset === 'rose' ||
    src.accentPreset === 'lavender'
  ) {
    clean.accentPreset = src.accentPreset;
  }

  if (typeof src.coopRoomCode === 'string') {
    const safeRoom = normalizeRoomOrSyncCode(src.coopRoomCode, 3, 32);
    if (safeRoom) clean.coopRoomCode = safeRoom;
  }

  if (Array.isArray(src.bodyMeasurements)) {
    clean.bodyMeasurements = src.bodyMeasurements.slice(0, 50).map((entry) => {
      const e = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
      const out: { date: string; chest?: number; waist?: number; biceps?: number; thigh?: number; shoulders?: number } = {
        date: sanitizePlainText(e.date, 16) || new Date().toISOString().slice(0, 10),
      };
      for (const k of ['chest', 'waist', 'biceps', 'thigh', 'shoulders'] as const) {
        if (typeof e[k] === 'number' && Number.isFinite(e[k])) {
          out[k] = clampFiniteNumber(e[k], 10, 250, 0, true);
        }
      }
      return out;
    });
  }

  if (src.mealPrepPlan && typeof src.mealPrepPlan === 'object' && !Array.isArray(src.mealPrepPlan)) {
    const mp: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(src.mealPrepPlan as Record<string, unknown>).slice(0, 14)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (Array.isArray(v)) {
        mp[sanitizePlainText(k, 16)] = v.slice(0, 12).map((x) => sanitizePlainText(x, 64)).filter(Boolean);
      }
    }
    clean.mealPrepPlan = mp;
  }

  if (src.seasonPhase === 'bulk' || src.seasonPhase === 'maintain' || src.seasonPhase === 'cut') {
    clean.seasonPhase = src.seasonPhase;
  }

  if (src.morningCheckIn && typeof src.morningCheckIn === 'object' && !Array.isArray(src.morningCheckIn)) {
    const mc = src.morningCheckIn as Record<string, unknown>;
    clean.morningCheckIn = {
      date: sanitizePlainText(mc.date, 16) || new Date().toISOString().slice(0, 10),
      sleepHours: clampFiniteNumber(mc.sleepHours, 2, 14, 7.5, true),
      energy: clampFiniteNumber(mc.energy, 1, 5, 4, false),
      lightened: Boolean(mc.lightened),
    };
  }

  if (src.setTags && typeof src.setTags === 'object' && !Array.isArray(src.setTags)) {
    const tags: Record<string, 'working' | 'warmup' | 'drop' | 'failure'> = {};
    for (const [k, v] of Object.entries(src.setTags as Record<string, unknown>).slice(0, 500)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (v === 'working' || v === 'warmup' || v === 'drop' || v === 'failure') {
        tags[sanitizePlainText(k, 80)] = v;
      }
    }
    clean.setTags = tags;
  }

  if (src.equipmentNotes && typeof src.equipmentNotes === 'object' && !Array.isArray(src.equipmentNotes)) {
    const notes: Record<string, string> = {};
    for (const [k, v] of Object.entries(src.equipmentNotes as Record<string, unknown>).slice(0, 200)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      const safeVal = sanitizePlainText(v, 100);
      if (safeVal) notes[sanitizePlainText(k, 80)] = safeVal;
    }
    clean.equipmentNotes = notes;
  }

  if (src.progressionStreaks && typeof src.progressionStreaks === 'object' && !Array.isArray(src.progressionStreaks)) {
    const streaks: Record<string, number> = {};
    for (const [k, v] of Object.entries(src.progressionStreaks as Record<string, unknown>).slice(0, 200)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      streaks[sanitizePlainText(k, 80)] = clampFiniteNumber(v, -5, 10, 0, false);
    }
    clean.progressionStreaks = streaks;
  }

  return clean;
}

const MAX_PROGRAM_SHARE_CODE_LEN = 65_536;

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToUtf8(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export function encodeProgramShareCode(prog: TrainingProgram): string {
  const safeProg = sanitizeTrainingProgram(prog);
  if (!safeProg) {
    throw new Error('Некорректная программа для экспорта');
  }
  const compact = {
    t: safeProg.title,
    b: safeProg.badge,
    d: safeProg.description,
    w: safeProg.weeks,
  };
  const encoded = 'IRON-PROG:' + utf8ToBase64(JSON.stringify(compact));
  if (encoded.length > MAX_PROGRAM_SHARE_CODE_LEN) {
    throw new Error('Программа слишком большая для кода обмена');
  }
  return encoded;
}

export function decodeProgramShareCode(rawInput: string): TrainingProgram | null {
  if (typeof rawInput !== 'string') return null;
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > MAX_PROGRAM_SHARE_CODE_LEN) return null;
  const payloadB64 = trimmed.replace(/^IRON-PROG:/i, '').replace(/\s+/g, '');
  if (!payloadB64 || !/^[A-Za-z0-9+/=]+$/.test(payloadB64)) return null;

  try {
    const jsonText = base64ToUtf8(payloadB64);
    const parsed = safeJsonParse<Record<string, unknown>>(jsonText, MAX_PROGRAM_SHARE_CODE_LEN * 2);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    if (!Array.isArray(parsed.w) || parsed.w.length === 0) return null;

    return sanitizeTrainingProgram({
      id: `shared-${Date.now()}`,
      title: typeof parsed.t === 'string' ? parsed.t : 'Импортированный цикл',
      badge: typeof parsed.b === 'string' ? parsed.b : 'От друга',
      description: typeof parsed.d === 'string' ? parsed.d : 'Импортировано по коду',
      isBuiltIn: false,
      weeks: parsed.w,
    });
  } catch {
    return null;
  }
}
