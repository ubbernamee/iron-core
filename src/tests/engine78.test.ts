import { describe, expect, it, beforeEach } from 'vitest';
import {
  _resetEventLogForTests,
  appendActionEvent,
  computeRealRestTelemetrySec,
  mergeEventLogs,
  popLatestUndoableEvent,
  SetToggledPayload,
} from '../storage/eventLog';
import { Kalman1D, SensorVbtTracker } from '../services/motionSensors';
import { decryptBackupInWorker, encryptBackupInWorker, parseProgramInWorker } from '../services/backgroundWorker';
import { FullBackupPayload } from '../types';

describe('IRON CORE 7.8 Engineering Suite', () => {
  beforeEach(() => {
    _resetEventLogForTests();
  });

  it('tracks atomic events, multi-step undo, and deterministic CRDT merge', () => {
    const e1 = appendActionEvent<SetToggledPayload>('SET_TOGGLED', 'Жим 100 кг', {
      keys: ['b0-s0'],
      nextDone: true,
      prevStates: { 'b0-s0': false },
      weightKg: 100,
    });
    const e2 = appendActionEvent<SetToggledPayload>('SET_TOGGLED', 'Жим 100 кг #2', {
      keys: ['b0-s1'],
      nextDone: true,
      prevStates: { 'b0-s1': false },
      weightKg: 100,
    });
    expect(e2.seq).toBe(e1.seq + 1);

    const undone = popLatestUndoableEvent();
    expect(undone?.id).toBe(e2.id);
    expect(undone?.undone).toBe(true);

    const merged = mergeEventLogs([e1, e2], [{ ...e2, undone: true }]);
    expect(merged).toHaveLength(2);
    expect(merged[1].undone).toBe(true);
  });

  it('computes real rest telemetry from completed set timestamps', () => {
    const now = Date.now();
    const fakeEvents = [
      { id: '1', seq: 1, deviceId: 'd1', ts: now - 360_000, type: 'SET_TOGGLED' as const, label: 's1', payload: { keys: ['a'], nextDone: true, prevStates: {} } },
      { id: '2', seq: 2, deviceId: 'd1', ts: now - 180_000, type: 'SET_TOGGLED' as const, label: 's2', payload: { keys: ['b'], nextDone: true, prevStates: {} } },
      { id: '3', seq: 3, deviceId: 'd1', ts: now - 60_000, type: 'SET_TOGGLED' as const, label: 's3', payload: { keys: ['c'], nextDone: true, prevStates: {} } },
    ];
    const tel = computeRealRestTelemetrySec(fakeEvents);
    expect(tel.samples).toBe(2);
    expect(tel.avgRestSec).toBe(150);
  });

  it('smooths accelerometer noise with 1D Kalman filter and detects concentric reps', () => {
    const kf = new Kalman1D();
    const s1 = kf.update(5);
    const s2 = kf.update(5);
    expect(s2).toBeGreaterThan(s1);

    const tracker = new SensorVbtTracker();
    let t = 1000;
    // Simulate eccentric dip followed by concentric drive and lockout
    for (let i = 0; i < 15; i++) {
      tracker.pushSample(0, -2.8, 0, (t += 20), false);
    }
    for (let i = 0; i < 20; i++) {
      tracker.pushSample(0, 3.6, 0, (t += 20), false);
    }
    let finalSnap = tracker.pushSample(0, 0.0, 0, (t += 20), false);
    for (let i = 0; i < 10; i++) {
      finalSnap = tracker.pushSample(0, 0.0, 0, (t += 20), false);
    }
    expect(finalSnap.repsCount).toBe(1);
    expect(finalSnap.lastRepVelocityMs).toBeGreaterThan(0.18);
  });

  it('offloads AES-256-GCM backup crypto and program parsing cleanly via fallback in Node', async () => {
    const secret = 'IronCore78StrongPass!';
    const samplePayload: FullBackupPayload = {
      schemaVersion: 3,
      exportedAt: '2026-12-10T10:00:00.000Z',
      programs: [],
      activeProgramId: 'p1',
      programPositions: { p1: { week: 1, dayIdx: 0 } },
      exercises: [],
      completedSets: { 'w1-d0-i0-b0-s0': true },
      mealTemplates: [],
      nutritionLog: { bodyweight: 82, dayType: 'workout', entries: [] },
      iosSettings: {
        hapticsEnabled: true,
        wakeLockEnabled: false,
        shortcutsIslandEnabled: false,
        shortcutName: 'IronCoreTimer',
        soundEffectsEnabled: true,
      },
    };
    const env = await encryptBackupInWorker(samplePayload, secret);
    const dec = await decryptBackupInWorker(env, secret);
    expect(dec.activeProgramId).toBe('p1');
    expect(dec.completedSets).toEqual({ 'w1-d0-i0-b0-s0': true });

    const weeks = await parseProgramInWorker('День 1\nЖим лёжа 80% 4x5');
    expect(weeks.length).toBeGreaterThan(0);
  });
});
