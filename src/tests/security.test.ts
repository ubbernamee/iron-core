import { describe, expect, it } from 'vitest';
import {
  clampFiniteNumber,
  generateSecureSyncCode,
  normalizeRoomOrSyncCode,
  sanitizeBackupPayload,
  sanitizeMealTemplate,
  sanitizeMultilineText,
  sanitizePlainText,
  sanitizeSafeHttpUrl,
  sanitizeUserProfile,
} from '../utils/security';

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
    expect((profile as Record<string, unknown>).role).toBeUndefined();
    expect((profile as Record<string, unknown>).isAdmin).toBeUndefined();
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
});
