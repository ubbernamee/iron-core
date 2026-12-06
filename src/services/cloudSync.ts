import { createClient, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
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

export function isCloudConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isCloudConfigured()) return null;
  if (!client) {
    client = createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    });
  }
  return client;
}

export async function ensureCloudAuthSession(): Promise<string | null> {
  const sb = getSupabaseClient();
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


export async function getCloudAccessToken(): Promise<string | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  try {
    const { data } = await sb.auth.getSession();
    return data.session?.access_token || null;
  } catch {
    return null;
  }
}

export interface CloudAccountInfo {
  userId: string;
  email: string | null;
  isAnonymous: boolean;
}

export async function getCloudAccountInfo(): Promise<CloudAccountInfo | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  try {
    const { data } = await sb.auth.getSession();
    const user = data.session?.user;
    if (!user?.id) return null;
    return {
      userId: user.id,
      email: user.email || null,
      isAnonymous: Boolean(user.is_anonymous),
    };
  } catch {
    return null;
  }
}

/**
 * Links current anonymous session to an email (preserving existing `auth.uid()`),
 * or sends a Magic Link / OTP sign-in code if the email already exists on another device.
 */
export async function sendCloudEmailLink(
  rawEmail: string
): Promise<{ ok: boolean; mode?: 'linked' | 'otp'; message: string }> {
  const sb = getSupabaseClient();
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

export async function signOutCloudAccount(): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  try {
    await sb.auth.signOut();
  } catch {}
}

export async function syncWorkoutSessionToCloud(
  session: WorkoutSessionRecord
): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase не настроен.' };
  const userId = await ensureCloudAuthSession();
  if (!userId) return { ok: false, error: 'Анонимная авторизация Supabase отключена.' };

  const { error } = await sb.from('workout_sessions').upsert({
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
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function syncNutritionDayToCloud(
  day: NutritionDayRecord
): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase не настроен.' };
  const userId = await ensureCloudAuthSession();
  if (!userId) return { ok: false, error: 'Анонимная авторизация Supabase отключена.' };

  const { error } = await sb.from('nutrition_days').upsert({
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
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function pushBackupToCloud(
  syncCode: string,
  payload: FullBackupPayload
): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabaseClient();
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

  let storedPayload: unknown = payload;
  try {
    storedPayload = await encryptBackupEnvelope(payload, cleanCode);
  } catch {
    storedPayload = payload;
  }

  const { error } = await sb.from('ironcore_backups').upsert({
    sync_code: cleanCode,
    user_id: userId,
    payload: storedPayload,
    updated_at: new Date().toISOString(),
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function pullBackupFromCloud(
  syncCode: string
): Promise<{ ok: boolean; payload?: Partial<FullBackupPayload>; error?: string }> {
  const sb = getSupabaseClient();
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

export interface LiveGymPeerState {
  name: string;
  exercise: string;
  weightKg: number | null;
  reps: number;
  completedSets: number;
  totalSets: number;
  tonnageKg?: number;
  updatedAt: number;
}

export interface LiveGymReaction {
  from: string;
  emoji: string;
  label: string;
  at: number;
}

const ALLOWED_REACTION_EMOJIS = new Set(['🔥', '⚡', '🦾', '💪', '🏆']);

function sanitizePeerState(raw: unknown): LiveGymPeerState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = sanitizePlainText(obj.name, 28);
  if (!name) return null;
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
    updatedAt: clampFiniteNumber(obj.updatedAt, 0, Number.MAX_SAFE_INTEGER, Date.now(), false),
  };
}

export function joinLiveGymRoom(
  roomCode: string,
  myState: LiveGymPeerState,
  onPeersChange: (peers: LiveGymPeerState[]) => void,
  onReaction?: (reaction: LiveGymReaction) => void
): {
  updateMyState: (next: LiveGymPeerState) => void;
  sendReaction: (emoji: string, label: string) => void;
  leave: () => void;
} | null {
  const sb = getSupabaseClient();
  if (!sb) return null;

  const safeRoom = normalizeRoomOrSyncCode(roomCode, 3, 32) || 'gym-bros';
  const myKey = `${sanitizePlainText(myState.name, 16) || 'athlete'}-${Math.random().toString(36).slice(2, 8)}`;
  let latestState: LiveGymPeerState = sanitizePeerState(myState) || myState;
  let isSubscribed = false;
  const peersMap = new Map<string, LiveGymPeerState>();

  const emitPeers = () => {
    onPeersChange(Array.from(peersMap.values()));
  };

  const channel: RealtimeChannel = sb.channel(`ironcore-gym-${safeRoom}`, {
    config: {
      presence: { key: myKey },
      broadcast: { self: true },
    },
  });

  channel
    .on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState<LiveGymPeerState>();
      const activeKeys = new Set<string>();
      Object.entries(state).forEach(([key, entries]) => {
        activeKeys.add(key);
        const latest = sanitizePeerState(entries[entries.length - 1]);
        if (latest) {
          const prev = peersMap.get(key);
          if (!prev || (latest.updatedAt || 0) >= (prev.updatedAt || 0)) {
            peersMap.set(key, latest);
          }
        }
      });
      for (const key of Array.from(peersMap.keys())) {
        if (!activeKeys.has(key)) peersMap.delete(key);
      }
      emitPeers();
    })
    .on('broadcast', { event: 'peer-update' }, ({ payload }) => {
      if (payload?.key && typeof payload.key === 'string' && payload?.state) {
        const cleanPeer = sanitizePeerState(payload.state);
        if (cleanPeer) {
          peersMap.set(payload.key, cleanPeer);
          emitPeers();
        }
      }
    })
    .on('broadcast', { event: 'gym-reaction' }, ({ payload }) => {
      if (payload?.from && payload?.key !== myKey) {
        const rawEmoji = String(payload.emoji || '🔥');
        onReaction?.({
          from: sanitizePlainText(payload.from, 28) || 'Атлет',
          emoji: ALLOWED_REACTION_EMOJIS.has(rawEmoji) ? rawEmoji : '🔥',
          label: sanitizePlainText(payload.label, 24),
          at: clampFiniteNumber(payload.at, 0, Number.MAX_SAFE_INTEGER, Date.now(), false),
        });
      }
    })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        isSubscribed = true;
        await channel.track(latestState);
      }
    });

  return {
    updateMyState: (next: LiveGymPeerState) => {
      const cleanNext = sanitizePeerState(next) || next;
      latestState = cleanNext;
      peersMap.set(myKey, cleanNext);
      emitPeers();
      if (isSubscribed) {
        void channel.send({
          type: 'broadcast',
          event: 'peer-update',
          payload: { key: myKey, state: cleanNext },
        });
        void channel.track(cleanNext);
      }
    },
    sendReaction: (emoji: string, label: string) => {
      if (isSubscribed) {
        const safeEmoji = ALLOWED_REACTION_EMOJIS.has(emoji) ? emoji : '🔥';
        const safeLabel = sanitizePlainText(label, 24);
        void channel.send({
          type: 'broadcast',
          event: 'gym-reaction',
          payload: { key: myKey, from: latestState.name, emoji: safeEmoji, label: safeLabel, at: Date.now() },
        });
      }
    },
    leave: () => {
      isSubscribed = false;
      void sb.removeChannel(channel);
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
