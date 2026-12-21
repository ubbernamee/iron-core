import { describe, expect, it } from 'vitest';
import {
  clampFiniteNumber,
  decodeProgramShareCode,
  encodeProgramShareCode,
  generateSecureSyncCode,
  normalizeRoomOrSyncCode,
  safeJsonParse,
  sanitizeBackupPayload,
  stripDangerousKeys,
  sanitizeMealTemplate,
  sanitizeMultilineText,
  sanitizePlainText,
  sanitizeSafeHttpUrl,
  sanitizeUserProfile,
} from '../utils/security';
import { decryptBackupEnvelope, encryptBackupEnvelope, isEncryptedBackupEnvelope } from '../utils/cryptoBackup';
import { redactSensitiveText } from '../utils/crashLogger';

describe('IRON CORE security & input sanitization', () => {
  it('strips HTML/XSS tags and control characters from plain text', () => {
    const payload = '<script>alert("xss")</script><img src=x onerror=alert(1)>Максим\u0000';
    expect(sanitizePlainText(payload, 50)).toBe('Максим');
  });

  it('enforces max length on plain and multiline text', () => {
    expect(sanitizePlainText('a'.repeat(200), 32)).toHaveLength(32);
    const multi = 'Неделя 1\n<script>evil()</script>Пн\nПрисед 4x6 @ 75%';
    const cleaned = sanitizeMultilineText(multi, 200);
    expect(cleaned).not.toContain('<script>');
    expect(cleaned).toContain('Неделя 1');
  });

  it('blocks privilege escalation / mass assignment on UserProfile', () => {
    const rawAttack = {
      name: '<b>Hacker</b>',
      gender: 'female',
      avatarColor: 'invalid-color',
      syncCode: 'iron-valid123',
      onboarded: true,
      role: 'admin',
      isAdmin: true,
      __proto__: { polluted: true },
    };

    const profile = sanitizeUserProfile(rawAttack, 'iron-fallback1');
    expect(profile).toEqual({
      name: 'Hacker',
      gender: 'female',
      avatarColor: 'sky',
      syncCode: 'iron-valid123',
      onboarded: true,
    });
    expect((profile as unknown as Record<string, unknown>).role).toBeUndefined();
    expect((profile as unknown as Record<string, unknown>).isAdmin).toBeUndefined();
  });

  it('clamps negative and extreme business numbers safely', () => {
    expect(clampFiniteNumber(-500, 10, 600, 100)).toBe(10);
    expect(clampFiniteNumber(999999, 0, 3500, 0, false)).toBe(3500);
    expect(clampFiniteNumber(Number.NaN, 0, 100, 42)).toBe(42);
  });

  it('rejects javascript: and data: URLs in recipe video links', () => {
    expect(sanitizeSafeHttpUrl('javascript:alert(1)')).toBe('');
    expect(sanitizeSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe('');
    expect(sanitizeSafeHttpUrl('https://t.me/pp_golovnogo_mozga/12')).toBe(
      'https://t.me/pp_golovnogo_mozga/12'
    );
  });

  it('sanitizes MealTemplate macros against negative or huge AI-injected values', () => {
    const meal = sanitizeMealTemplate({
      name: '<svg onload=alert(1)>Творог с бананом',
      kcal: -1200,
      p: 9999,
      f: -10,
      c: 45,
      video: 'javascript:evil()',
    });
    expect(meal).not.toBeNull();
    expect(meal!.name).toBe('Творог с бананом');
    expect(meal!.kcal).toBe(0);
    expect(meal!.p).toBe(400);
    expect(meal!.f).toBe(0);
    expect(meal!.c).toBe(45);
    expect(meal!.video).toBe('');
  });

  it('sanitizes full backup JSON payloads and strips prototype pollution keys', () => {
    const maliciousJson = JSON.parse(
      '{"__proto__":{"admin":true},"waterMl":-500,"userProfile":{"name":"<script>x</script>Атлет","role":"superadmin"},"exercises":[{"id":"bench","name":"Жим","oneRepMax":-200,"barbellWeight":20,"step":2.5}]}'
    );
    const clean = sanitizeBackupPayload(maliciousJson, 'iron-safe1234');
    expect(clean.waterMl).toBe(0);
    expect(clean.userProfile).toMatchObject({ name: 'Атлет' });
    expect((clean.userProfile as Record<string, unknown>).role).toBeUndefined();
    expect(clean.exercises?.[0].oneRepMax).toBe(10);
    expect(({} as Record<string, unknown>).admin).toBeUndefined();
  });

  it('validates room/sync codes and generates strong sync codes', () => {
    expect(normalizeRoomOrSyncCode('ab', 8, 64)).toBe('');
    expect(normalizeRoomOrSyncCode('  IRON-Team_01!@#  ', 8, 64)).toBe('iron-team_01');
    const code = generateSecureSyncCode();
    expect(code).toMatch(/^iron-[a-z0-9]{6}-[a-z0-9]{6}$/);
  });

  it('safely encodes and decodes IRON-PROG share codes and strips XSS/malicious fields', () => {
    const code = encodeProgramShareCode({
      id: 'p1',
      title: '<script>alert(1)</script>Силовой цикл',
      badge: '4W',
      description: 'Описание',
      isBuiltIn: false,
      weeks: [
        {
          week: 1,
          title: 'Неделя 1',
          days: [
            {
              day: 'День 1',
              title: 'Верх',
              items: [
                {
                  name: '<img src=x onerror=alert(1)>Жим лёжа',
                  exId: 'bench',
                  isBase: true,
                  note: '',
                  blocks: [{ pct: 75, reps: 5, sets: 4 }],
                },
              ],
            },
          ],
        },
      ],
    });
    expect(code.startsWith('IRON-PROG:')).toBe(true);
    const decoded = decodeProgramShareCode(code);
    expect(decoded).not.toBeNull();
    expect(decoded!.title).toBe('Силовой цикл');
    expect(decoded!.weeks[0].days[0].items[0].name).toBe('Жим лёжа');
    expect(decoded!.isBuiltIn).toBe(false);
  });

  it('rejects oversized, corrupted, or non-program share codes', () => {
    expect(decodeProgramShareCode('')).toBeNull();
    expect(decodeProgramShareCode('IRON-PROG:not-valid-base64!!!')).toBeNull();
    expect(decodeProgramShareCode('IRON-PROG:' + 'A'.repeat(70_000))).toBeNull();
  });

  it('sanitizes v2.5 backup fields (bodyMeasurements, mealPrepPlan, seasonPhase, setTags, equipmentNotes)', () => {
    const clean = sanitizeBackupPayload(
      {
        seasonPhase: 'bulk',
        bodyMeasurements: [{ date: '2026-12-06', chest: 9999, waist: -20 }],
        mealPrepPlan: { Пн: ['meal-1', '<script>x</script>meal-2'] },
        setTags: { 'k1': 'warmup', 'k2': 'invalid-tag' as unknown as 'working' },
        equipmentNotes: { 'Жим лёжа': '<b>Стойка 5</b>' },
      },
      'iron-safe1234'
    );
    expect(clean.seasonPhase).toBe('bulk');
    expect(clean.bodyMeasurements?.[0].chest).toBe(250);
    expect(clean.bodyMeasurements?.[0].waist).toBe(10);
    expect(clean.mealPrepPlan?.['Пн']).toEqual(['meal-1', 'meal-2']);
    expect(clean.setTags).toEqual({ k1: 'warmup' });
    expect(clean.equipmentNotes?.['Жим лёжа']).toBe('Стойка 5');
  });

  it('encrypts and decrypts FullBackupPayload with AES-256-GCM E2EE and rejects wrong key or tampering', async () => {
    const samplePayload = {
      programs: [],
      activeProgramId: 'p1',
      programPositions: {},
      exercises: [],
      completedSets: {},
      mealTemplates: [],
      nutritionLog: { bodyweight: 82, dayType: 'workout' as const, entries: [] },
      iosSettings: {
        hapticsEnabled: true,
        wakeLockEnabled: true,
        shortcutsIslandEnabled: false,
        shortcutName: '',
        soundEffectsEnabled: true,
      },
    };

    const envelope = await encryptBackupEnvelope(samplePayload, 'iron-secret-key1');
    expect(isEncryptedBackupEnvelope(envelope)).toBe(true);
    expect(envelope.ciphertext.length).toBeGreaterThan(20);

    const decrypted = await decryptBackupEnvelope(envelope, 'iron-secret-key1');
    expect(decrypted.activeProgramId).toBe('p1');
    expect(decrypted.nutritionLog?.bodyweight).toBe(82);

    await expect(decryptBackupEnvelope(envelope, 'wrong-key-9999')).rejects.toThrow();

    const tampered = { ...envelope, sha256: '0'.repeat(64) };
    await expect(decryptBackupEnvelope(tampered, 'iron-secret-key1')).rejects.toThrow();
  });

  it('redacts emails, JWTs, sync codes, and IRON-PROG tokens from crash logs', () => {
    const raw = 'Error for user@example.com Bearer eyJhbGciOiJIUzI1NiJ9.abc.def code iron-abc123-def456 IRON-PROG:AAAA';
    const clean = redactSensitiveText(raw);
    expect(clean).not.toContain('user@example.com');
    expect(clean).not.toContain('eyJhbGci');
    expect(clean).not.toContain('iron-abc123-def456');
    expect(clean).not.toContain('IRON-PROG:AAAA');
    const urlMsg = 'Unable to preload CSS for https://iron-core-abcd12.vercel.app/assets/LandingPage-xyz.css';
    expect(redactSensitiveText(urlMsg)).toContain('iron-core-abcd12.vercel.app');
  });

  it('strips __proto__, constructor, and prototype pollution keys in safeJsonParse and backup import', () => {
    const poisonedJson = '{"__proto__":{"polluted":true},"constructor":{"prototype":{"hacked":1}},"activeProgramId":"p1","completedSets":{"__proto__":true,"w1-d0-i0-b0-s0":true}}';
    const parsed = safeJsonParse<Record<string, unknown>>(poisonedJson);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(parsed, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(parsed, 'constructor')).toBe(false);

    const sanitized = sanitizeBackupPayload(parsed, 'iron-safe1234');
    expect(sanitized.activeProgramId).toBe('p1');
    expect(sanitized.completedSets?.['w1-d0-i0-b0-s0']).toBe(true);
  });

  it('guards against deeply nested JSON DoS payloads', () => {
    let deep: Record<string, unknown> = { leaf: 1 };
    for (let i = 0; i < 30; i++) {
      deep = { nested: deep };
    }
    expect(() => stripDangerousKeys(deep)).toThrow();
  });

  it('redacts OpenRouter keys, Supabase keys, and query secrets from crash logs', () => {
    const raw = 'Failed request sk-or-v1-abcdef1234567890 sbp_secretkey123456789 ?apikey=mysecret123&token=tok999';
    const clean = redactSensitiveText(raw);
    expect(clean).not.toContain('sk-or-v1-');
    expect(clean).not.toContain('sbp_secretkey');
    expect(clean).not.toContain('mysecret123');
    expect(clean).not.toContain('tok999');
  });
});
