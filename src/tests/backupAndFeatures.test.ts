import { describe, expect, it } from 'vitest';
import {
  decryptBackupEnvelope,
  encryptBackupEnvelope,
  isEncryptedBackupEnvelope,
} from '../utils/cryptoBackup';
import { suggestMacroFinishers } from '../utils/macroFinisher';
import { calculateDOTS, calculateE1RM, calculatePlatesPerSide, roundToStep } from '../engine/math';
import { FullBackupPayload, MealTemplate } from '../types';

const SAMPLE_PAYLOAD: FullBackupPayload = {
  schemaVersion: 3,
  exportedAt: '2026-12-09T10:00:00.000Z',
  programs: [],
  exercises: [
    {
      id: 'bench',
      name: 'Жим штанги лёжа',
      shortName: 'Жим',
      aliases: ['жим'],
      oneRepMax: 105,
      barbellWeight: 20,
      step: 2.5,
      history: [{ date: '2026-11-01', weight: 100 }],
    },
  ],
  completedSets: { 'w1-d0-i0-b0-s0': true },
  mealTemplates: [],
  nutritionLog: { bodyweight: 80, dayType: 'workout', entries: [] },
  activeProgramId: 'p1',
  programPositions: { p1: { week: 1, dayIdx: 0 } },
  iosSettings: {
    hapticsEnabled: true,
    wakeLockEnabled: false,
    shortcutsIslandEnabled: false,
    shortcutName: 'IronCoreTimer',
    soundEffectsEnabled: true,
  },
};

describe('E2EE Backup Encryption (cryptoBackup)', () => {
  it('encrypts and decrypts FullBackupPayload with integrity verification', async () => {
    const env = await encryptBackupEnvelope(SAMPLE_PAYLOAD, 'IRON-TEST-KEY-99');
    expect(isEncryptedBackupEnvelope(env)).toBe(true);
    expect(env.__e2ee).toBe('aes-256-gcm-v2');
    expect(env.iterations).toBe(310_000);
    expect(env.ciphertext.length).toBeGreaterThan(20);

    const restored = await decryptBackupEnvelope(env, '  iron-test-key-99 ');
    expect(restored.exercises?.[0]?.oneRepMax).toBe(105);
    expect(restored.completedSets?.['w1-d0-i0-b0-s0']).toBe(true);
  });

  it('rejects wrong decryption key', async () => {
    const env = await encryptBackupEnvelope(SAMPLE_PAYLOAD, 'CORRECT-KEY-1');
    await expect(decryptBackupEnvelope(env, 'WRONG-KEY-2')).rejects.toThrow();
  });

  it('rejects tampered SHA-256 checksum', async () => {
    const env = await encryptBackupEnvelope(SAMPLE_PAYLOAD, 'KEY-TAMPER-TEST');
    const tampered = { ...env, sha256: '0'.repeat(64) };
    await expect(decryptBackupEnvelope(tampered, 'KEY-TAMPER-TEST')).rejects.toThrow();
  });
});

describe('Macro Finisher Suggestions', () => {
  const templates: MealTemplate[] = [
    {
      id: 'm1',
      category: 'Ужин',
      name: 'Индейка с овощами',
      kcal: 280,
      p: 38,
      f: 6,
      c: 14,
      portionNote: '250 г',
      ingredients: 'индейка, овощи',
      steps: '',
    },
  ];

  it('returns empty list when remaining protein is already covered (<= 5g)', () => {
    expect(suggestMacroFinishers(4, 300, templates)).toEqual([]);
  });

  it('suggests relevant high-protein options and includes combo when remaining protein >= 40g', () => {
    const res = suggestMacroFinishers(52, 420, templates);
    expect(res.length).toBeGreaterThan(0);
    expect(res.length).toBeLessThanOrEqual(4);
    expect(res.some((r) => r.id === 'combo-curd-whey' || r.p >= 30)).toBe(true);
  });
});

describe('Strength Math Edge Cases', () => {
  it('handles barbell-only and fractional weights cleanly', () => {
    expect(calculatePlatesPerSide(20, 20)).toEqual({ plates: [], perSideKg: 0 });
    expect(calculatePlatesPerSide(15, 20)).toEqual({ plates: [], perSideKg: 0 });
    const res = calculatePlatesPerSide(102.5, 20);
    expect(res.perSideKg).toBe(41.25);
    expect(res.plates.map((p) => p.weight)).toEqual([25, 15, 1.25]);
  });

  it('guards invalid inputs in roundToStep, calculateE1RM and calculateDOTS', () => {
    expect(roundToStep(Number.NaN, 2.5, 20)).toBe(20);
    expect(roundToStep(10, 2.5, 20)).toBe(20);
    expect(calculateE1RM(100, 1)).toBe(100);
    expect(calculateE1RM(0, 5)).toBe(0);
    expect(calculateDOTS(500, 30)).toBe(0);
    expect(calculateDOTS(500, 82.5)).toBeGreaterThan(300);
  });
});
