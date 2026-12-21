/**
 * Zero-jank Web Worker bridge with automatic main-thread fallback (Node/Vitest/restricted WebViews).
 * Keeps 310,000-iteration PBKDF2 + AES-256-GCM encryption and heavy parsing completely off the 120Hz UI thread.
 */

import type { EncryptedBackupEnvelope } from '../utils/cryptoBackup';
import { parseUniversalProgram } from '../engine/parser';
import { AcwrReport, computeAcwrReport } from '../engine/acwrEngine';
import { FullBackupPayload, NutritionDayRecord, WorkoutSessionRecord, WorkoutWeek } from '../types';

interface PendingTask {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
}

let workerInstance: Worker | null = null;
let workerFailed = false;
let taskSeq = 1;
const pending = new Map<number, PendingTask>();

function getWorker(): Worker | null {
  if (workerFailed || typeof window === 'undefined' || typeof Worker === 'undefined') {
    return null;
  }
  if (!workerInstance) {
    try {
      workerInstance = new Worker(new URL('../workers/ironCore.worker.ts', import.meta.url), {
        type: 'module',
      });
      workerInstance.onmessage = (ev: MessageEvent<{ id: number; ok: boolean; result?: unknown; error?: string }>) => {
        const msg = ev.data;
        if (!msg) return;
        const entry = pending.get(msg.id);
        if (!entry) return;
        pending.delete(msg.id);
        if (msg.ok) entry.resolve(msg.result);
        else entry.reject(new Error(msg.error || 'Worker task failed'));
      };
      workerInstance.onerror = () => {
        workerFailed = true;
        for (const [, p] of pending) {
          p.reject(new Error('Worker crashed'));
        }
        pending.clear();
        workerInstance?.terminate();
        workerInstance = null;
      };
    } catch {
      workerFailed = true;
      return null;
    }
  }
  return workerInstance;
}

function runWorkerTask<T>(payload: Record<string, unknown>, fallback: () => Promise<T>): Promise<T> {
  const w = getWorker();
  if (!w) return fallback();

  const id = taskSeq++;
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id);
        void fallback().then(resolve, reject);
      }
    }, 15_000);

    pending.set(id, {
      resolve: (val) => {
        window.clearTimeout(timer);
        resolve(val as T);
      },
      reject: (err) => {
        window.clearTimeout(timer);
        // Propagate real passphrase/decryption errors; only fallback on worker crash
        if (err.message === 'Worker crashed') {
          void fallback().then(resolve, reject);
        } else {
          reject(err);
        }
      },
    });

    try {
      w.postMessage({ id, ...payload });
    } catch {
      window.clearTimeout(timer);
      pending.delete(id);
      void fallback().then(resolve, reject);
    }
  });
}

export function encryptBackupInWorker(
  payload: FullBackupPayload,
  passphrase: string
): Promise<EncryptedBackupEnvelope> {
  return runWorkerTask<EncryptedBackupEnvelope>(
    { type: 'encryptBackup', payload, passphrase },
    async () => {
      const { encryptBackupEnvelope } = await import('../utils/cryptoBackup');
      return encryptBackupEnvelope(payload, passphrase);
    }
  );
}

export function decryptBackupInWorker(
  envelope: EncryptedBackupEnvelope,
  passphrase: string
): Promise<Partial<FullBackupPayload>> {
  return runWorkerTask<Partial<FullBackupPayload>>(
    { type: 'decryptBackup', envelope, passphrase },
    async () => {
      const { decryptBackupEnvelope } = await import('../utils/cryptoBackup');
      return decryptBackupEnvelope(envelope, passphrase);
    }
  );
}

export function parseProgramInWorker(rawText: string): Promise<WorkoutWeek[]> {
  return runWorkerTask<WorkoutWeek[]>(
    { type: 'parseProgram', rawText },
    async () => parseUniversalProgram(rawText)
  );
}

export function computeAcwrInWorker(
  sessions: WorkoutSessionRecord[],
  todayTonnageKg: number
): Promise<AcwrReport> {
  return runWorkerTask<AcwrReport>(
    { type: 'computeAcwr', sessions, todayTonnageKg },
    async () => computeAcwrReport(sessions, todayTonnageKg)
  );
}

export function buildCycleCsvInWorker(
  sessions: WorkoutSessionRecord[],
  nutritionDays: NutritionDayRecord[]
): Promise<string> {
  return runWorkerTask<string>(
    { type: 'buildCsv', sessions, nutritionDays },
    async () => {
      const { buildCycleCsvString } = await import('../utils/cycleReportExport');
      return buildCycleCsvString(sessions, nutritionDays);
    }
  );
}
