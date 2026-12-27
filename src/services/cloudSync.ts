import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { FullBackupPayload, NutritionDayRecord, WorkoutSessionRecord } from '../types';
import { decryptBackupEnvelope, encryptBackupEnvelope } from '../utils/cryptoBackup';
import {
  clampFiniteNumber,
  normalizeRoomOrSyncCode,
  sanitizeBackupPayload,
  sanitizePlainText,
} from '../utils/security';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

let client: SupabaseClient | null = null;
let clientPromise: Promise<SupabaseClient | null> | null = null;

export function isCloudConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

export async function getSupabaseClient(): Promise<SupabaseClient | null> {
  if (!isCloudConfigured()) return null;
  if (client) return client;
  if (!clientPromise) {
    clientPromise = import('@supabase/supabase-js')
      .then(({ createClient }) => {
        if (!client) {
          client = createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
            auth: {
              persistSession: true,
              autoRefreshToken: true,
              detectSessionInUrl: true,
            },
          });
        }
        return client;
      })
      .catch(() => {
        clientPromise = null;
        return null;
      });
  }
  return clientPromise;
}

export async function ensureCloudAuthSession(): Promise<string | null> {
  const sb = await getSupabaseClient();
  if (!sb) return null;
  try {
    const { data: existing } = await sb.auth.getSession();
    if (existing.session?.user?.id) {
      return existing.session.user.id;
    }
    const { data: anon, error } = await sb.auth.signInAnonymously();
    if (error || !anon.user?.id) return null;
    return anon.user.id;
  } catch {
    return null;
  }
}


export async function getCloudAccessToken(ensureSession = false): Promise<string | null> {
  const sb = await getSupabaseClient();
  if (!sb) return null;
  try {
    const { data } = await sb.auth.getSession();
    if (data.session?.access_token) {
      return data.session.access_token;
    }
    if (!ensureSession) return null;
    const uid = await ensureCloudAuthSession();
    if (!uid) return null;
    const { data: refreshed } = await sb.auth.getSession();
    return refreshed.session?.access_token || null;
  } catch {
    return null;
  }
}

export interface CloudAccountInfo {
  userId: string;
  email: string | null;
  isAnonymous: boolean;
  provider?: string | null;
  avatarUrl?: string | null;
  fullName?: string | null;
}

function mapSupabaseUser(user: {
  id?: string;
  email?: string | null;
  is_anonymous?: boolean;
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
} | null | undefined): CloudAccountInfo | null {
  if (!user?.id) return null;
  const meta = user.user_metadata || {};
  const appMeta = user.app_metadata || {};
  const provider =
    typeof appMeta.provider === 'string' && appMeta.provider !== 'anonymous'
      ? appMeta.provider
      : null;
  const avatarUrl =
    typeof meta.avatar_url === 'string'
      ? meta.avatar_url
      : typeof meta.picture === 'string'
        ? meta.picture
        : null;
  const fullName =
    typeof meta.full_name === 'string'
      ? meta.full_name
      : typeof meta.name === 'string'
        ? meta.name
        : null;
  return {
    userId: user.id,
    email: user.email || null,
    isAnonymous: Boolean(user.is_anonymous),
    provider,
    avatarUrl,
    fullName,
  };
}

export async function getCloudAccountInfo(): Promise<CloudAccountInfo | null> {
  const sb = await getSupabaseClient();
  if (!sb) return null;
  try {
    const { data } = await sb.auth.getSession();
    return mapSupabaseUser(data.session?.user);
  } catch {
    return null;
  }
}

export async function subscribeCloudAuthChanges(
  onChange: (account: CloudAccountInfo | null) => void
): Promise<() => void> {
  const sb = await getSupabaseClient();
  if (!sb) return () => {};
  try {
    const { data } = await sb.auth.getSession();
    onChange(mapSupabaseUser(data.session?.user));
    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      onChange(mapSupabaseUser(session?.user));
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  } catch {
    return () => {};
  }
}

/**
 * Links current anonymous session to an email (preserving existing `auth.uid()`),
 * or sends a Magic Link / OTP sign-in code if the email already exists on another device.
 */
export async function sendCloudEmailLink(
  rawEmail: string
): Promise<{ ok: boolean; mode?: 'linked' | 'otp'; message: string }> {
  const sb = await getSupabaseClient();
  if (!sb) return { ok: false, message: 'Supabase не настроен в переменных окружения.' };

  const email = rawEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, message: 'Введи корректный адрес электронной почты.' };
  }

  try {
    const { data: sessionData } = await sb.auth.getSession();
    const currentUser = sessionData.session?.user;

    if (currentUser?.is_anonymous) {
      const { error: linkErr } = await sb.auth.updateUser({ email });
      if (!linkErr) {
        return {
          ok: true,
          mode: 'linked',
          message: `Письмо подтверждения отправлено на ${email}. После клика твой текущий ID сохранится для всех устройств ✓`,
        };
      }
    }

    const { error: otpErr } = await sb.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
      },
    });
    if (otpErr) {
      return { ok: false, message: otpErr.message };
    }
    return {
      ok: true,
      mode: 'otp',
      message: `Ссылка для входа отправлена на ${email} ✓`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Ошибка привязки почты',
    };
  }
}


export type OAuthProviderId = 'apple' | 'google';

/** Flip to true once Apple Developer Services ID & .p8 key are configured in Supabase */
export const APPLE_AUTH_ENABLED = false;

export async function signInWithOAuthProvider(
  provider: OAuthProviderId
): Promise<{ ok: boolean; message?: string }> {
  const sb = await getSupabaseClient();
  if (!sb) {
    return { ok: false, message: 'Облако Supabase не настроено в переменных окружения.' };
  }
  try {
    const redirectTo =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : undefined;
    const { error } = await sb.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo,
        queryParams:
          provider === 'google'
            ? { access_type: 'offline', prompt: 'select_account' }
            : undefined,
      },
    });
    if (error) {
      return { ok: false, message: error.message };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Ошибка входа через провайдера',
    };
  }
}

export async function signOutCloudAccount(): Promise<void> {
  const sb = await getSupabaseClient();
  if (!sb) return;
  try {
    await sb.auth.signOut();
  } catch {}
}

/**
 * Records initial legal consent timestamps in public.user_profiles without overwriting
 * existing timestamps (only fills null/missing fields).
 */
export async function syncPendingLegalConsentsToCloud(consents: {
  termsAcceptedAt: string;
  pdConsentAcceptedAt: string;
}): Promise<boolean> {
  const sb = await getSupabaseClient();
  if (!sb) return false;
  try {
    const { data: sessionData } = await sb.auth.getSession();
    const user = sessionData.session?.user;
    if (!user || user.is_anonymous) return false;

    const { data: existing, error: selectErr } = await sb
      .from('user_profiles')
      .select('terms_accepted_at, pd_consent_accepted_at')
      .eq('user_id', user.id)
      .maybeSingle();

    if (selectErr) return false;

    const nextTerms = existing?.terms_accepted_at || consents.termsAcceptedAt;
    const nextPd = existing?.pd_consent_accepted_at || consents.pdConsentAcceptedAt;

    if (existing?.terms_accepted_at && existing?.pd_consent_accepted_at) {
      return true;
    }

    const { error: upsertErr } = await sb.from('user_profiles').upsert(
      {
        user_id: user.id,
        terms_accepted_at: nextTerms,
        pd_consent_accepted_at: nextPd,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
    return !upsertErr;
  } catch {
    return false;
  }
}

/**
 * Calls SECURITY DEFINER RPC `delete_my_account` to remove all cloud data and auth.users row,
 * then signs out the current session.
 */
export async function deleteCloudAccount(): Promise<{ ok: boolean; message?: string }> {
  const sb = await getSupabaseClient();
  if (!sb) return { ok: false, message: 'Supabase не настроен.' };
  try {
    const { error } = await sb.rpc('delete_my_account');
    if (error) {
      return {
        ok: false,
        message: error.message || 'Не удалось удалить аккаунт на сервере.',
      };
    }
    try {
      await sb.auth.signOut();
    } catch {}
    return { ok: true };
  } catch {
    return { ok: false, message: 'Ошибка сети при удалении аккаунта.' };
  }
}

const CLOUD_REQUEST_TIMEOUT_MS = 10_000;

async function withCloudTimeout<T>(promise: PromiseLike<T>, timeoutMs = CLOUD_REQUEST_TIMEOUT_MS): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(promise),
      new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error('Превышено время ожидания облака.')), timeoutMs);
      }),
    ]);
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
}

export async function syncWorkoutSessionToCloud(
  session: WorkoutSessionRecord
): Promise<{ ok: boolean; error?: string }> {
  try {
    const sb = await getSupabaseClient();
    if (!sb) return { ok: false, error: 'Supabase не настроен.' };
    const userId = await ensureCloudAuthSession();
    if (!userId) return { ok: false, error: 'Анонимная авторизация Supabase отключена.' };

    const { error } = await withCloudTimeout(
      sb.from('workout_sessions').upsert(
        {
          id: sanitizePlainText(session.id, 80),
          user_id: userId,
          session_date: sanitizePlainText(session.date, 20),
          program_id: sanitizePlainText(session.programId, 64),
          program_title: sanitizePlainText(session.programTitle, 80),
          week: clampFiniteNumber(session.week, 1, 52, 1, false),
          day_title: sanitizePlainText(session.dayTitle, 80),
          tonnage_kg: clampFiniteNumber(session.tonnageKg, 0, 250000, 0, false),
          completed_sets: clampFiniteNumber(session.completedSets, 0, 500, 0, false),
          total_sets: clampFiniteNumber(session.totalSets, 0, 500, 0, false),
          exercises: session.exercises,
          muscle_load: session.muscleLoad,
          updated_at: session.updatedAt,
        },
        { onConflict: 'user_id,id' }
      )
    );
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Ошибка сети при сохранении тренировки.' };
  }
}

export async function syncNutritionDayToCloud(
  day: NutritionDayRecord
): Promise<{ ok: boolean; error?: string }> {
  try {
    const sb = await getSupabaseClient();
    if (!sb) return { ok: false, error: 'Supabase не настроен.' };
    const userId = await ensureCloudAuthSession();
    if (!userId) return { ok: false, error: 'Анонимная авторизация Supabase отключена.' };

    const { error } = await withCloudTimeout(
      sb.from('nutrition_days').upsert({
        user_id: userId,
        day_date: sanitizePlainText(day.date, 20),
        bodyweight: clampFiniteNumber(day.bodyweight, 30, 300, 78, true),
        day_type: day.dayType === 'rest' ? 'rest' : 'workout',
        kcal: clampFiniteNumber(day.kcal, 0, 15000, 0, false),
        protein: clampFiniteNumber(day.p, 0, 1000, 0, false),
        fat: clampFiniteNumber(day.f, 0, 1000, 0, false),
        carbs: clampFiniteNumber(day.c, 0, 1500, 0, false),
        water_ml: clampFiniteNumber(day.waterMl, 0, 15000, 0, false),
        entries: day.entries,
        updated_at: day.updatedAt,
      })
    );
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Ошибка сети при сохранении питания.' };
  }
}

export async function pushBackupToCloud(
  syncCode: string,
  payload: FullBackupPayload
): Promise<{ ok: boolean; error?: string }> {
  const sb = await getSupabaseClient();
  if (!sb) return { ok: false, error: 'Добавь VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY в Vercel.' };

  const cleanCode = normalizeRoomOrSyncCode(syncCode, 8, 64);
  if (!cleanCode) {
    return {
      ok: false,
      error: 'Код облака должен содержать от 8 до 64 символов (латиница, цифры, - или _).',
    };
  }

  const userId = await ensureCloudAuthSession();
  if (!userId) {
    return {
      ok: false,
      error: 'Включи Anonymous Sign-Ins в Supabase Auth (защита от доступа к чужим бэкапам).',
    };
  }

  // Fail-closed E2EE: never fall back to storing plaintext backup in the cloud
  let storedPayload: unknown;
  try {
    storedPayload = await encryptBackupEnvelope(payload, cleanCode);
  } catch {
    return {
      ok: false,
      error: 'Ошибка шифрования бэкапа (AES-256-GCM). Загрузка в облако отменена ради безопасности.',
    };
  }

  const { error } = await sb.from('ironcore_backups').upsert(
    {
      sync_code: cleanCode,
      user_id: userId,
      payload: storedPayload,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,sync_code' }
  );
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export const ACCOUNT_PRIMARY_SYNC_CODE = 'account_primary';

function deriveAccountCryptoKey(userId: string): string {
  return `ic-acct-v1-${userId}`;
}

/**
 * Full account-wide encrypted push (works identically for Google, Email, and Apple auth).
 * Uses deterministic sync_code = 'account_primary' under RLS-protected user_id.
 */
async function getValidAccountUser(
  sb: SupabaseClient,
  forceRefresh = false
): Promise<{ id: string } | null> {
  try {
    if (!forceRefresh) {
      const { data: sessionData } = await sb.auth.getSession();
      const session = sessionData.session;
      const nowSec = Math.floor(Date.now() / 1000);
      const isFresh =
        Boolean(session?.access_token) &&
        (!session?.expires_at || session.expires_at - nowSec > 90);
      if (isFresh && session?.user?.id && !session.user.is_anonymous) {
        return { id: session.user.id };
      }
    }
    const { data: refreshed } = await sb.auth.refreshSession();
    const user = refreshed.session?.user;
    if (user?.id && !user.is_anonymous) {
      return { id: user.id };
    }
    return null;
  } catch {
    return null;
  }
}

function isAuthRetryableError(msg?: string): boolean {
  if (!msg) return false;
  const low = msg.toLowerCase();
  return low.includes('jwt') || low.includes('expired') || low.includes('401') || low.includes('unauthorized');
}

export async function pushAccountStateToCloud(
  payload: FullBackupPayload
): Promise<{ ok: boolean; updatedAt?: string; error?: string }> {
  const sb = await getSupabaseClient();
  if (!sb) return { ok: false, error: 'Облако не настроено.' };

  let user = await getValidAccountUser(sb, false);
  if (!user) {
    return { ok: false, error: 'Требуется вход в аккаунт.' };
  }

  let storedPayload: unknown;
  try {
    storedPayload = await encryptBackupEnvelope(payload, deriveAccountCryptoKey(user.id));
  } catch {
    return { ok: false, error: 'Ошибка шифрования данных перед отправкой.' };
  }

  const nowIso = new Date().toISOString();
  let { error } = await sb.from('ironcore_backups').upsert(
    {
      sync_code: ACCOUNT_PRIMARY_SYNC_CODE,
      user_id: user.id,
      payload: storedPayload,
      updated_at: nowIso,
    },
    { onConflict: 'user_id,sync_code' }
  );

  if (error && isAuthRetryableError(error.message)) {
    user = await getValidAccountUser(sb, true);
    if (user) {
      const retryRes = await sb.from('ironcore_backups').upsert(
        {
          sync_code: ACCOUNT_PRIMARY_SYNC_CODE,
          user_id: user.id,
          payload: storedPayload,
          updated_at: nowIso,
        },
        { onConflict: 'user_id,sync_code' }
      );
      error = retryRes.error;
    }
  }

  if (error) return { ok: false, error: error.message };
  return { ok: true, updatedAt: nowIso };
}

/**
 * Full account-wide encrypted pull (works identically for Google, Email, and Apple auth).
 */
export async function pullAccountStateFromCloud(): Promise<{
  ok: boolean;
  found: boolean;
  updatedAt?: string;
  payload?: Partial<FullBackupPayload>;
  error?: string;
}> {
  const sb = await getSupabaseClient();
  if (!sb) return { ok: false, found: false, error: 'Облако не настроено.' };

  let user = await getValidAccountUser(sb, false);
  if (!user) {
    return { ok: false, found: false, error: 'Требуется вход в аккаунт.' };
  }

  let { data, error } = await sb
    .from('ironcore_backups')
    .select('payload, updated_at')
    .eq('sync_code', ACCOUNT_PRIMARY_SYNC_CODE)
    .eq('user_id', user.id)
    .maybeSingle();

  if (error && isAuthRetryableError(error.message)) {
    user = await getValidAccountUser(sb, true);
    if (user) {
      const retryRes = await sb
        .from('ironcore_backups')
        .select('payload, updated_at')
        .eq('sync_code', ACCOUNT_PRIMARY_SYNC_CODE)
        .eq('user_id', user.id)
        .maybeSingle();
      data = retryRes.data;
      error = retryRes.error;
    }
  }

  if (error) return { ok: false, found: false, error: error.message };
  if (!user) {
    return { ok: false, found: false, error: 'Требуется вход в аккаунт.' };
  }
  if (!data?.payload) {
    return { ok: true, found: false };
  }

  try {
    const decrypted = await decryptBackupEnvelope(data.payload, deriveAccountCryptoKey(user.id));
    const sanitized = sanitizeBackupPayload(decrypted, ACCOUNT_PRIMARY_SYNC_CODE);
    return {
      ok: true,
      found: true,
      updatedAt: typeof data.updated_at === 'string' ? data.updated_at : undefined,
      payload: sanitized,
    };
  } catch (e) {
    return {
      ok: false,
      found: true,
      error: e instanceof Error ? e.message : 'Не удалось расшифровать облачную копию.',
    };
  }
}

export async function pullBackupFromCloud(
  syncCode: string
): Promise<{ ok: boolean; payload?: Partial<FullBackupPayload>; error?: string }> {
  const sb = await getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase не настроен в переменных окружения.' };

  const cleanCode = normalizeRoomOrSyncCode(syncCode, 8, 64);
  if (!cleanCode) {
    return {
      ok: false,
      error: 'Код облака должен содержать от 8 до 64 символов (латиница, цифры, - или _).',
    };
  }

  const userId = await ensureCloudAuthSession();
  if (!userId) {
    return {
      ok: false,
      error: 'Нет активной сессии Supabase Auth (проверь Anonymous Sign-Ins).',
    };
  }

  const { data, error } = await sb
    .from('ironcore_backups')
    .select('payload')
    .eq('sync_code', cleanCode)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) return { ok: false, error: error.message };
  if (!data?.payload) {
    return { ok: false, error: 'Сохранений для твоего аккаунта с таким кодом не найдено.' };
  }

  try {
    const decrypted = await decryptBackupEnvelope(data.payload, cleanCode);
    const sanitized = sanitizeBackupPayload(decrypted, cleanCode);
    return { ok: true, payload: sanitized };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'Повреждённый формат облачного бэкапа.',
    };
  }
}

export interface CoopSetSnapshot {
  weightKg: number | null;
  reps: number;
  done: boolean;
  rpe?: number | null;
}

export interface CoopExerciseSnapshot {
  name: string;
  sets: CoopSetSnapshot[];
}

export interface LiveGymPeerState {
  name: string;
  exercise: string;
  weightKg: number | null;
  reps: number;
  completedSets: number;
  totalSets: number;
  tonnageKg?: number;
  status?: 'working' | 'resting' | 'done';
  restEndsAt?: number | null;
  roomMode?: 'sync' | 'free';
  oneBarMode?: boolean;
  turnOwner?: string | null;
  turnUpdatedAt?: number;
  dotsScore?: number;
  intensityPct?: number;
  todayMuscleLoad?: Record<string, number>;
  dayTitle?: string;
  programName?: string;
  prBanner?: string | null;
  workoutBlocks?: CoopExerciseSnapshot[];
  updatedAt: number;
}

export interface LiveGymTurnPass {
  from: string;
  to: string;
  at: number;
}

export interface LiveGymReaction {
  from: string;
  emoji: string;
  label: string;
  at: number;
}

const ALLOWED_REACTION_EMOJIS = new Set(['🔥', '⚡', '🦾', '💪', '🏆', '']); // iron-gate-ignore: protocol allowlist, not UI

function sanitizeWorkoutBlocks(raw: unknown): CoopExerciseSnapshot[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: CoopExerciseSnapshot[] = [];
  for (let i = 0; i < Math.min(raw.length, 16); i++) {
    const item = raw[i] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object') continue;
    const name = sanitizePlainText(item.name, 48);
    if (!name) continue;
    const rawSets = Array.isArray(item.sets) ? item.sets : [];
    const sets: CoopSetSnapshot[] = [];
    for (let s = 0; s < Math.min(rawSets.length, 12); s++) {
      const st = rawSets[s] as Record<string, unknown> | null;
      if (!st || typeof st !== 'object') continue;
      sets.push({
        weightKg:
          st.weightKg === null || st.weightKg === undefined
            ? null
            : clampFiniteNumber(st.weightKg, 0, 600, 0, true),
        reps: clampFiniteNumber(st.reps, 0, 200, 0, false),
        done: Boolean(st.done),
        rpe:
          st.rpe === null || st.rpe === undefined
            ? null
            : clampFiniteNumber(st.rpe, 1, 10, 8, true),
      });
    }
    out.push({ name, sets });
  }
  return out;
}

function sanitizePeerState(raw: unknown): LiveGymPeerState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = sanitizePlainText(obj.name, 28);
  if (!name) return null;
  const rawStatus = obj.status;
  const status: 'working' | 'resting' | 'done' =
    rawStatus === 'resting' || rawStatus === 'done' ? rawStatus : 'working';
  const roomMode: 'sync' | 'free' = obj.roomMode === 'free' ? 'free' : 'sync';
  return {
    name,
    exercise: sanitizePlainText(obj.exercise, 48) || 'Тренировка',
    weightKg:
      obj.weightKg === null || obj.weightKg === undefined
        ? null
        : clampFiniteNumber(obj.weightKg, 0, 600, 0, true),
    reps: clampFiniteNumber(obj.reps, 0, 200, 0, false),
    completedSets: clampFiniteNumber(obj.completedSets, 0, 200, 0, false),
    totalSets: clampFiniteNumber(obj.totalSets, 0, 200, 0, false),
    tonnageKg:
      obj.tonnageKg !== undefined ? clampFiniteNumber(obj.tonnageKg, 0, 250000, 0, false) : undefined,
    status,
    restEndsAt:
      obj.restEndsAt === null || obj.restEndsAt === undefined
        ? null
        : clampFiniteNumber(obj.restEndsAt, 0, Number.MAX_SAFE_INTEGER, 0, false),
    roomMode,
    oneBarMode: Boolean(obj.oneBarMode),
    turnOwner:
      typeof obj.turnOwner === 'string' ? sanitizePlainText(obj.turnOwner, 28) || null : null,
    turnUpdatedAt:
      obj.turnUpdatedAt !== undefined
        ? clampFiniteNumber(obj.turnUpdatedAt, 0, Number.MAX_SAFE_INTEGER, 0, false)
        : undefined,
    dotsScore:
      obj.dotsScore !== undefined ? clampFiniteNumber(obj.dotsScore, 0, 1000, 0, true) : undefined,
    intensityPct:
      obj.intensityPct !== undefined ? clampFiniteNumber(obj.intensityPct, 0, 130, 0, false) : undefined,
    todayMuscleLoad: (() => {
      if (!obj.todayMuscleLoad || typeof obj.todayMuscleLoad !== 'object') return undefined;
      const out: Record<string, number> = {};
      for (const [k, v] of Object.entries(obj.todayMuscleLoad as Record<string, unknown>)) {
        if (typeof k === 'string' && k.length <= 20) {
          out[k] = clampFiniteNumber(v, 0, 100, 0, false);
        }
      }
      return out;
    })(),
    dayTitle: typeof obj.dayTitle === 'string' ? sanitizePlainText(obj.dayTitle, 48) : undefined,
    programName:
      typeof obj.programName === 'string' ? sanitizePlainText(obj.programName, 48) : undefined,
    prBanner:
      typeof obj.prBanner === 'string' ? sanitizePlainText(obj.prBanner, 64) || null : null,
    workoutBlocks: sanitizeWorkoutBlocks(obj.workoutBlocks),
    updatedAt: clampFiniteNumber(obj.updatedAt, 0, Number.MAX_SAFE_INTEGER, Date.now(), false),
  };
}

export function joinLiveGymRoom(
  roomCode: string,
  myState: LiveGymPeerState,
  onPeersChange: (peers: LiveGymPeerState[]) => void,
  onReaction?: (reaction: LiveGymReaction) => void,
  onTurnPass?: (turn: LiveGymTurnPass) => void
): {
  updateMyState: (next: LiveGymPeerState) => void;
  sendReaction: (emoji: string, label: string) => void;
  passTurn: (toName: string) => void;
  requestSnapshots: () => void;
  leave: () => void;
} | null {
  if (!isCloudConfigured()) return null;

  const safeRoom = normalizeRoomOrSyncCode(roomCode, 6, 32) || 'gym-01-live';
  const randBytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(randBytes);
  } else {
    for (let i = 0; i < randBytes.length; i++) randBytes[i] = Math.floor(Math.random() * 256);
  }
  const randHex = Array.from(randBytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const myKey = `${sanitizePlainText(myState.name, 16) || 'athlete'}-${randHex}`;

  let latestState: LiveGymPeerState = sanitizePeerState(myState) || myState;
  let isSubscribed = false;
  const peersMap = new Map<string, LiveGymPeerState>();
  const verifiedPresenceKeys = new Set<string>([myKey]);
  const MAX_ROOM_PEERS = 24;

  // Client-side anti-flood rate limiters for untrusted Realtime broadcasts
  let updateWindowStart = Date.now();
  let updateWindowCount = 0;
  const lastReactionByKey = new Map<string, number>();

  const emitPeers = () => {
    onPeersChange(Array.from(peersMap.values()));
  };

  let activeClient: SupabaseClient | null = null;
  let activeChannel: RealtimeChannel | null = null;
  let leftEarly = false;

  void getSupabaseClient().then((sb) => {
    if (!sb || leftEarly) return;
    activeClient = sb;
    const channel: RealtimeChannel = sb.channel(`ironcore-gym-${safeRoom}`, {
      config: {
        presence: { key: myKey },
        broadcast: { self: false },
      },
    });
    activeChannel = channel;

    channel
    .on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState<LiveGymPeerState>();
      const activeKeys = new Set<string>([myKey]);
      let added = 0;
      Object.entries(state).forEach(([key, entries]) => {
        if (added >= MAX_ROOM_PEERS && !peersMap.has(key)) return;
        activeKeys.add(key);
        const latest = sanitizePeerState(entries[entries.length - 1]);
        if (latest) {
          const prev = peersMap.get(key);
          if (!prev || (latest.updatedAt || 0) >= (prev.updatedAt || 0)) {
            peersMap.set(key, latest);
          }
          added += 1;
        }
      });
      verifiedPresenceKeys.clear();
      activeKeys.forEach((k) => verifiedPresenceKeys.add(k));
      for (const key of Array.from(peersMap.keys())) {
        if (!activeKeys.has(key)) peersMap.delete(key);
      }
      emitPeers();
    })
    .on('broadcast', { event: 'peer-update' }, ({ payload }) => {
      const now = Date.now();
      if (now - updateWindowStart > 1000) {
        updateWindowStart = now;
        updateWindowCount = 0;
      }
      if (++updateWindowCount > 25) return;

      const senderKey = typeof payload?.key === 'string' ? payload.key : '';
      // Anti-spoofing: ignore attempts to overwrite own card or spoof keys outside active presence
      if (!senderKey || senderKey === myKey || !verifiedPresenceKeys.has(senderKey)) return;
      if (payload?.state) {
        const cleanPeer = sanitizePeerState(payload.state);
        if (cleanPeer) {
          peersMap.set(senderKey, cleanPeer);
          emitPeers();
        }
      }
    })
    .on('broadcast', { event: 'gym-reaction' }, ({ payload }) => {
      const senderKey = typeof payload?.key === 'string' ? payload.key : '';
      if (!senderKey || senderKey === myKey) return;

      const now = Date.now();
      const prevAt = lastReactionByKey.get(senderKey) || 0;
      if (now - prevAt < 400) return;
      lastReactionByKey.set(senderKey, now);
      if (lastReactionByKey.size > 64) {
        const oldest = lastReactionByKey.keys().next().value;
        if (oldest) lastReactionByKey.delete(oldest);
      }

      const rawEmoji = typeof payload?.emoji === 'string' ? payload.emoji : '';
      const safeLabel = sanitizePlainText(payload?.label, 48);
      if (payload?.from || safeLabel) {
        onReaction?.({
          from: sanitizePlainText(payload?.from, 28) || 'Напарник',
          emoji: ALLOWED_REACTION_EMOJIS.has(rawEmoji) ? rawEmoji : '',
          label: safeLabel || 'Мощно!',
          at: clampFiniteNumber(payload?.at, 0, Number.MAX_SAFE_INTEGER, now, false),
        });
      }
    })
    .on('broadcast', { event: 'turn-pass' }, ({ payload }) => {
      const senderKey = typeof payload?.key === 'string' ? payload.key : '';
      if (!senderKey || senderKey === myKey) return;
      const to = sanitizePlainText(payload?.to, 28);
      const from = sanitizePlainText(payload?.from, 28) || 'Напарник';
      const at = clampFiniteNumber(payload?.at, 0, Number.MAX_SAFE_INTEGER, Date.now(), false);
      if (to) {
        onTurnPass?.({ from, to, at });
      }
    })
    .on('broadcast', { event: 'request-snapshot' }, ({ payload }) => {
      const senderKey = typeof payload?.key === 'string' ? payload.key : '';
      if (!senderKey || senderKey === myKey) return;
      if (isSubscribed && activeChannel) {
        void activeChannel.send({
          type: 'broadcast',
          event: 'peer-update',
          payload: { key: myKey, state: latestState },
        });
      }
    })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED' && !leftEarly) {
        isSubscribed = true;
        await channel.track(latestState);
        void channel.send({
          type: 'broadcast',
          event: 'request-snapshot',
          payload: { key: myKey },
        });
      }
    });
  });

  // iOS Safari lock-screen recovery: re-track & request fresh snapshots on wake
  const onVisibilityWake = () => {
    if (document.visibilityState === 'visible' && !leftEarly && isSubscribed && activeChannel) {
      void activeChannel.track(latestState);
      void activeChannel.send({
        type: 'broadcast',
        event: 'request-snapshot',
        payload: { key: myKey },
      });
    }
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityWake);
  }

  return {
    updateMyState: (next: LiveGymPeerState) => {
      const cleanNext = sanitizePeerState(next) || next;
      latestState = cleanNext;
      peersMap.set(myKey, cleanNext);
      emitPeers();
      if (isSubscribed && activeChannel) {
        void activeChannel.send({
          type: 'broadcast',
          event: 'peer-update',
          payload: { key: myKey, state: cleanNext },
        });
        void activeChannel.track(cleanNext);
      }
    },
    sendReaction: (emoji: string, label: string) => {
      if (activeChannel) {
        const safeEmoji = ALLOWED_REACTION_EMOJIS.has(emoji) ? emoji : '';
        const safeLabel = sanitizePlainText(label, 48);
        void activeChannel.send({
          type: 'broadcast',
          event: 'gym-reaction',
          payload: { key: myKey, from: latestState.name, emoji: safeEmoji, label: safeLabel, at: Date.now() },
        });
      }
    },
    passTurn: (toName: string) => {
      const safeTo = sanitizePlainText(toName, 28);
      if (!safeTo) return;
      const now = Date.now();
      latestState = { ...latestState, turnOwner: safeTo, turnUpdatedAt: now, updatedAt: now };
      if (isSubscribed && activeChannel) {
        void activeChannel.send({
          type: 'broadcast',
          event: 'turn-pass',
          payload: { key: myKey, from: latestState.name, to: safeTo, at: now },
        });
        void activeChannel.send({
          type: 'broadcast',
          event: 'peer-update',
          payload: { key: myKey, state: latestState },
        });
        void activeChannel.track(latestState);
      }
    },
    requestSnapshots: () => {
      if (isSubscribed && activeChannel) {
        void activeChannel.send({
          type: 'broadcast',
          event: 'request-snapshot',
          payload: { key: myKey },
        });
      }
    },
    leave: () => {
      leftEarly = true;
      isSubscribed = false;
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityWake);
      }
      if (activeClient && activeChannel) {
        void activeClient.removeChannel(activeChannel);
      }
      activeChannel = null;
    },
  };
}

type QueuedCloudItem =
  | { kind: 'workout'; data: WorkoutSessionRecord }
  | { kind: 'nutrition'; data: NutritionDayRecord };

const OFFLINE_QUEUE_KEY = 'ironcore_cloud_offline_queue_v1';

function readOfflineQueue(): QueuedCloudItem[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw || raw.length > 512_000) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .slice(-40)
      .filter((item): item is QueuedCloudItem => {
        if (!item || typeof item !== 'object') return false;
        if (item.kind === 'workout') {
          return Boolean(item.data && typeof item.data.id === 'string' && typeof item.data.date === 'string');
        }
        if (item.kind === 'nutrition') {
          return Boolean(item.data && typeof item.data.date === 'string');
        }
        return false;
      });
  } catch {
    return [];
  }
}

function writeOfflineQueue(items: QueuedCloudItem[]): void {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items.slice(-40)));
  } catch {}
}

export function enqueueOfflineCloudItem(item: QueuedCloudItem): void {
  const queue = readOfflineQueue();
  const deduped = queue.filter((q) => {
    if (q.kind !== item.kind) return true;
    if (q.kind === 'workout' && item.kind === 'workout') return q.data.id !== item.data.id;
    if (q.kind === 'nutrition' && item.kind === 'nutrition') return q.data.date !== item.data.date;
    return true;
  });
  deduped.push(item);
  writeOfflineQueue(deduped);
}

export async function flushOfflineCloudQueue(): Promise<number> {
  if (!isCloudConfigured() || (typeof navigator !== 'undefined' && !navigator.onLine)) return 0;
  const queue = readOfflineQueue();
  if (queue.length === 0) return 0;

  const remaining: QueuedCloudItem[] = [];
  let flushed = 0;

  for (const item of queue) {
    const res =
      item.kind === 'workout'
        ? await syncWorkoutSessionToCloud(item.data)
        : await syncNutritionDayToCloud(item.data);
    if (res.ok) flushed++;
    else remaining.push(item);
  }

  writeOfflineQueue(remaining);
  return flushed;
}

export async function syncWorkoutSessionReliable(session: WorkoutSessionRecord): Promise<void> {
  if (!isCloudConfigured()) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    enqueueOfflineCloudItem({ kind: 'workout', data: session });
    return;
  }
  const res = await syncWorkoutSessionToCloud(session);
  if (!res.ok) {
    enqueueOfflineCloudItem({ kind: 'workout', data: session });
  }
}

export async function syncNutritionDayReliable(day: NutritionDayRecord): Promise<void> {
  if (!isCloudConfigured()) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    enqueueOfflineCloudItem({ kind: 'nutrition', data: day });
    return;
  }
  const res = await syncNutritionDayToCloud(day);
  if (!res.ok) {
    enqueueOfflineCloudItem({ kind: 'nutrition', data: day });
  }
}

let offlineListenerBound = false;
export function initOfflineCloudSync(): void {
  if (typeof window === 'undefined' || offlineListenerBound) return;
  offlineListenerBound = true;
  window.addEventListener('online', () => {
    void flushOfflineCloudQueue();
  });
  void flushOfflineCloudQueue();
}
