import { openDB, DBSchema, IDBPDatabase } from 'idb';
import {
  BUILT_IN_PROGRAM_IDS,
  DEFAULT_EXERCISES,
  DEFAULT_MEAL_TEMPLATES,
} from '../data/defaults';
import {
  ExerciseConfig,
  FullBackupPayload,
  MealTemplate,
  NutritionDayRecord,
  NutritionLog,
  SessionState,
  TrainingProgram,
  WorkoutSessionRecord,
} from '../types';

export const CURRENT_SCHEMA_VERSION = 3;
const DB_NAME = 'ironcore-db';
const DB_VERSION = 3;

export interface SnapshotRecord {
  id?: number;
  createdAt: string;
  reason: string;
  payload: FullBackupPayload;
}

interface IronCoreDB extends DBSchema {
  kv: {
    key: string;
    value: unknown;
  };
  snapshots: {
    key: number;
    value: SnapshotRecord;
    indexes: { 'by-date': string };
  };
  workout_sessions: {
    key: string;
    value: WorkoutSessionRecord;
    indexes: { 'by-date': string };
  };
  nutrition_days: {
    key: string;
    value: NutritionDayRecord;
    indexes: { 'by-date': string };
  };
}

let dbPromise: Promise<IDBPDatabase<IronCoreDB>> | null = null;

export function getIronCoreDB(): Promise<IDBPDatabase<IronCoreDB>> {
  if (!dbPromise) {
    dbPromise = openDB<IronCoreDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('kv')) {
          db.createObjectStore('kv');
        }
        if (!db.objectStoreNames.contains('snapshots')) {
          const snapStore = db.createObjectStore('snapshots', {
            keyPath: 'id',
            autoIncrement: true,
          });
          snapStore.createIndex('by-date', 'createdAt');
        }
        if (!db.objectStoreNames.contains('workout_sessions')) {
          const sessStore = db.createObjectStore('workout_sessions', {
            keyPath: 'id',
          });
          sessStore.createIndex('by-date', 'date');
        }
        if (!db.objectStoreNames.contains('nutrition_days')) {
          const nutrStore = db.createObjectStore('nutrition_days', {
            keyPath: 'date',
          });
          nutrStore.createIndex('by-date', 'date');
        }
      },
    });
  }
  return dbPromise;
}

function readLegacyJson<T>(keys: string[]): T | null {
  for (const k of keys) {
    try {
      const raw = localStorage.getItem(k);
      if (raw) return JSON.parse(raw) as T;
    } catch {}
  }
  return null;
}

async function loadDefaultPrograms(): Promise<TrainingProgram[]> {
  const mod = await import('../data/programs');
  return mod.DEFAULT_PROGRAMS;
}

export function isPlaceholderProgram(p: TrainingProgram): boolean {
  return (
    p.badge === 'SYNC' &&
    (p.title === 'Загрузка программы...' ||
      p.description === 'Инициализация локальной базы тренировок')
  );
}

export async function mergeBuiltInPrograms(stored: TrainingProgram[]): Promise<TrainingProgram[]> {
  // Strip any accidentally persisted boot placeholder so the real built-in program ('path-100kg') is restored
  const cleaned = stored.filter((p) => !isPlaceholderProgram(p));
  const existingIds = new Set(cleaned.map((p) => p.id));
  const missingAny = BUILT_IN_PROGRAM_IDS.some((id) => !existingIds.has(id));
  if (!missingAny && cleaned.length > 0) {
    return cleaned;
  }
  const defaultPrograms = await loadDefaultPrograms();
  const merged = [...cleaned];
  for (const bp of defaultPrograms) {
    if (!existingIds.has(bp.id)) {
      merged.push(bp);
    }
  }
  return merged;
}

export interface HydratedStore {
  programs: TrainingProgram[];
  exercises: ExerciseConfig[];
  completedSets: Record<string, boolean>;
  mealTemplates: MealTemplate[];
  nutritionLog: NutritionLog;
  session: Partial<SessionState>;
  workoutSessions: WorkoutSessionRecord[];
  nutritionDays: NutritionDayRecord[];
  migratedFromLocalStorage: boolean;
}

export async function hydrateFromIndexedDB(): Promise<HydratedStore> {
  const db = await getIronCoreDB();
  const schemaVersion = (await db.get('kv', 'schemaVersion')) as number | undefined;

  let migrated = false;

  if (!schemaVersion) {
    const legacyPrograms = readLegacyJson<TrainingProgram[]>(['ironcore_v6_programs']);
    const legacyExercises = readLegacyJson<ExerciseConfig[]>(['ironcore_v5_ex', 'ironcore_ios_v5_ex']);
    const legacyCompleted = readLegacyJson<Record<string, boolean>>(['ironcore_v5_done', 'ironcore_ios_v5_done']);
    const legacyMeals = readLegacyJson<MealTemplate[]>(['ironcore_v5_meals']);
    const legacyNutr = readLegacyJson<NutritionLog>(['ironcore_v5_nutr', 'ironcore_ios_v5_nutr']);
    const legacySession = readLegacyJson<Partial<SessionState>>([
      'ironcore_v8_session',
      'ironcore_v7_session',
      'ironcore_v6_session',
      'ironcore_v5_session',
    ]);

    const initialPrograms = await mergeBuiltInPrograms(
      Array.isArray(legacyPrograms) && legacyPrograms.length > 0 ? legacyPrograms : []
    );
    const initialExercises =
      Array.isArray(legacyExercises) && legacyExercises.length > 0 ? legacyExercises : DEFAULT_EXERCISES;
    const initialCompleted = legacyCompleted && typeof legacyCompleted === 'object' ? legacyCompleted : {};
    const initialMeals =
      Array.isArray(legacyMeals) && legacyMeals.length > 0 ? legacyMeals : DEFAULT_MEAL_TEMPLATES;
    const initialNutr: NutritionLog = legacyNutr || {
      bodyweight: 78.0,
      dayType: 'workout',
      entries: [DEFAULT_MEAL_TEMPLATES[0]],
    };
    const initialSession: Partial<SessionState> = legacySession || {};

    const tx = db.transaction(['kv', 'snapshots'], 'readwrite');
    await Promise.all([
      tx.objectStore('kv').put(CURRENT_SCHEMA_VERSION, 'schemaVersion'),
      tx.objectStore('kv').put(initialPrograms, 'programs'),
      tx.objectStore('kv').put(initialExercises, 'exercises'),
      tx.objectStore('kv').put(initialCompleted, 'completedSets'),
      tx.objectStore('kv').put(initialMeals, 'mealTemplates'),
      tx.objectStore('kv').put(initialNutr, 'nutritionLog'),
      tx.objectStore('kv').put(initialSession, 'session'),
      tx.objectStore('snapshots').add({
        createdAt: new Date().toISOString(),
        reason: legacyPrograms || legacyExercises || legacyCompleted ? 'Миграция из localStorage' : 'Инициализация базы v3',
        payload: {
          schemaVersion: CURRENT_SCHEMA_VERSION,
          programs: initialPrograms,
          activeProgramId: initialSession.activeProgramId || 'path-100kg',
          programPositions: initialSession.programPositions || { 'path-100kg': { week: 1, dayIdx: 0 } },
          exercises: initialExercises,
          completedSets: initialCompleted,
          mealTemplates: initialMeals,
          nutritionLog: initialNutr,
          iosSettings: initialSession.iosSettings || {
            hapticsEnabled: true,
            wakeLockEnabled: true,
            shortcutsIslandEnabled: false,
            shortcutName: 'IronCoreTimer',
            soundEffectsEnabled: true,
          },
        },
      }),
      tx.done,
    ]);

    migrated = Boolean(legacyPrograms || legacyExercises || legacyCompleted);
    return {
      programs: initialPrograms,
      exercises: initialExercises,
      completedSets: initialCompleted,
      mealTemplates: initialMeals,
      nutritionLog: initialNutr,
      session: initialSession,
      workoutSessions: [],
      nutritionDays: [],
      migratedFromLocalStorage: migrated,
    };
  }

  if (schemaVersion < CURRENT_SCHEMA_VERSION) {
    await db.put('kv', CURRENT_SCHEMA_VERSION, 'schemaVersion');
  }

  const [rawPrograms, rawExercises, rawCompleted, rawMeals, rawNutr, rawSession, workoutSessions, nutritionDays] =
    await Promise.all([
      db.get('kv', 'programs') as Promise<TrainingProgram[] | undefined>,
      db.get('kv', 'exercises') as Promise<ExerciseConfig[] | undefined>,
      db.get('kv', 'completedSets') as Promise<Record<string, boolean> | undefined>,
      db.get('kv', 'mealTemplates') as Promise<MealTemplate[] | undefined>,
      db.get('kv', 'nutritionLog') as Promise<NutritionLog | undefined>,
      db.get('kv', 'session') as Promise<Partial<SessionState> | undefined>,
      db.getAll('workout_sessions'),
      db.getAll('nutrition_days'),
    ]);

  const builtInVideoMap = new Map(DEFAULT_MEAL_TEMPLATES.map((m) => [m.id, m.video]));
  let mealsVideoChanged = false;
  const syncedMeals = (Array.isArray(rawMeals) && rawMeals.length > 0 ? rawMeals : DEFAULT_MEAL_TEMPLATES).map(
    (m) => {
      if (builtInVideoMap.has(m.id)) {
        const targetVideo = builtInVideoMap.get(m.id);
        if (m.video !== targetVideo) {
          mealsVideoChanged = true;
          return { ...m, video: targetVideo };
        }
      }
      return m;
    }
  );
  if (rawMeals && mealsVideoChanged) {
    await db.put('kv', syncedMeals, 'mealTemplates');
  }

  const programs = await mergeBuiltInPrograms(
    Array.isArray(rawPrograms) && rawPrograms.length > 0 ? rawPrograms : []
  );
  if (
    rawPrograms &&
    (programs.length !== rawPrograms.length || rawPrograms.some(isPlaceholderProgram))
  ) {
    await db.put('kv', programs, 'programs');
  }

  return {
    programs,
    exercises: (() => {
      if (!Array.isArray(rawExercises) || rawExercises.length === 0) return DEFAULT_EXERCISES;
      const existingIds = new Set(rawExercises.map((e) => e.id));
      const missing = DEFAULT_EXERCISES.filter((d) => !existingIds.has(d.id));
      return missing.length > 0 ? [...rawExercises, ...missing] : rawExercises;
    })(),
    completedSets: rawCompleted || {},
    mealTemplates: syncedMeals,
    nutritionLog: rawNutr || { bodyweight: 78.0, dayType: 'workout', entries: [] },
    session: rawSession || {},
    workoutSessions: workoutSessions.sort((a, b) => b.date.localeCompare(a.date)),
    nutritionDays: nutritionDays.sort((a, b) => b.date.localeCompare(a.date)),
    migratedFromLocalStorage: false,
  };
}

export async function saveKV<T>(key: string, value: T): Promise<void> {
  let payload: unknown = value;
  if (key === 'programs' && Array.isArray(value)) {
    const cleaned = (value as TrainingProgram[]).filter((p) => !isPlaceholderProgram(p));
    if (cleaned.length === 0) return;
    payload = cleaned;
  }
  const db = await getIronCoreDB();
  await db.put('kv', payload, key);
}

export async function saveWorkoutSession(record: WorkoutSessionRecord): Promise<void> {
  const db = await getIronCoreDB();
  await db.put('workout_sessions', record);
}

export async function listWorkoutSessions(limit = 60): Promise<WorkoutSessionRecord[]> {
  const db = await getIronCoreDB();
  const all = await db.getAll('workout_sessions');
  return all.sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit);
}

export async function saveNutritionDay(record: NutritionDayRecord): Promise<void> {
  const db = await getIronCoreDB();
  await db.put('nutrition_days', record);
}

export async function listNutritionDays(limit = 60): Promise<NutritionDayRecord[]> {
  const db = await getIronCoreDB();
  const all = await db.getAll('nutrition_days');
  return all.sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit);
}

export async function createSafetySnapshot(reason: string, payload: FullBackupPayload): Promise<void> {
  const db = await getIronCoreDB();
  const tx = db.transaction('snapshots', 'readwrite');
  await tx.store.add({
    createdAt: new Date().toISOString(),
    reason,
    payload: { ...payload, schemaVersion: CURRENT_SCHEMA_VERSION },
  });
  const allKeys = await tx.store.getAllKeys();
  if (allKeys.length > 10) {
    const toDelete = allKeys.slice(0, allKeys.length - 10);
    for (const k of toDelete) {
      await tx.store.delete(k);
    }
  }
  await tx.done;
}

export async function listSafetySnapshots(): Promise<SnapshotRecord[]> {
  const db = await getIronCoreDB();
  const all = await db.getAll('snapshots');
  return all.reverse();
}

// ================= RELIABLE BATCHED PERSISTENCE WITH iOS PAGEHIDE FLUSH =================
const pendingKV = new Map<string, unknown>();
const pendingKVTimers = new Map<string, number>();
const pendingLS = new Map<string, unknown>();
const pendingLSTimers = new Map<string, number>();
let flushLifecycleBound = false;

function writeLocalStorageSafe(key: string, value: unknown): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {}
}

export async function flushPendingSaves(): Promise<void> {
  if (pendingLS.size > 0) {
    for (const tid of pendingLSTimers.values()) {
      window.clearTimeout(tid);
    }
    pendingLSTimers.clear();
    const lsEntries = Array.from(pendingLS.entries());
    pendingLS.clear();
    for (const [k, v] of lsEntries) {
      writeLocalStorageSafe(k, v);
    }
  }

  if (pendingKV.size === 0) return;
  for (const tid of pendingKVTimers.values()) {
    window.clearTimeout(tid);
  }
  pendingKVTimers.clear();

  const entries = Array.from(pendingKV.entries());
  pendingKV.clear();
  try {
    const db = await getIronCoreDB();
    const tx = db.transaction('kv', 'readwrite');
    for (const [k, v] of entries) {
      void tx.store.put(v, k);
    }
    await tx.done;
  } catch {
    for (const [k, v] of entries) {
      if (!pendingKV.has(k)) pendingKV.set(k, v);
    }
  }
}

function ensureFlushLifecycleBound(): void {
  if (flushLifecycleBound || typeof window === 'undefined') return;
  flushLifecycleBound = true;
  const onHide = () => {
    void flushPendingSaves();
  };
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      void flushPendingSaves();
    }
  };
  window.addEventListener('pagehide', onHide);
  document.addEventListener('visibilitychange', onVisibility);
}

export function scheduleSaveKV<T>(key: string, value: T, delayMs = 280): void {
  ensureFlushLifecycleBound();
  pendingKV.set(key, value);
  const existing = pendingKVTimers.get(key);
  if (existing !== undefined) {
    window.clearTimeout(existing);
  }
  const tid = window.setTimeout(() => {
    pendingKVTimers.delete(key);
    const latest = pendingKV.get(key);
    if (latest === undefined) return;
    pendingKV.delete(key);
    void saveKV(key, latest).catch((err) => {
      console.warn(`[IRON CORE DB] Не удалось сохранить "${key}" в IndexedDB:`, err);
      if (!pendingKV.has(key)) pendingKV.set(key, latest);
    });
  }, delayMs);
  pendingKVTimers.set(key, tid);
}

export function scheduleLocalStorageSave(key: string, value: unknown, delayMs = 280): void {
  ensureFlushLifecycleBound();
  pendingLS.set(key, value);
  const existing = pendingLSTimers.get(key);
  if (existing !== undefined) {
    window.clearTimeout(existing);
  }
  const tid = window.setTimeout(() => {
    pendingLSTimers.delete(key);
    if (!pendingLS.has(key)) return;
    const latest = pendingLS.get(key);
    pendingLS.delete(key);
    writeLocalStorageSafe(key, latest);
  }, delayMs);
  pendingLSTimers.set(key, tid);
}

/**
 * Cancels pending debounced writes, deletes IndexedDB (`ironcore-db`),
 * and wipes localStorage / sessionStorage for full account deletion.
 */
export async function clearAllLocalStorageAndDB(): Promise<void> {
  if (typeof window !== 'undefined') {
    for (const tid of pendingLSTimers.values()) window.clearTimeout(tid);
    pendingLSTimers.clear();
    pendingLS.clear();

    for (const tid of pendingKVTimers.values()) window.clearTimeout(tid);
    pendingKVTimers.clear();
    pendingKV.clear();
  }

  try {
    if (dbPromise) {
      const db = await dbPromise;
      db.close();
      dbPromise = null;
    }
  } catch {
    dbPromise = null;
  }

  if (typeof indexedDB !== 'undefined') {
    await new Promise<void>((resolve) => {
      try {
        const req = indexedDB.deleteDatabase(DB_NAME);
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  try {
    if (typeof localStorage !== 'undefined') localStorage.clear();
  } catch {}
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.clear();
  } catch {}
}
