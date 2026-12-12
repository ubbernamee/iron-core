import {
  decryptBackupEnvelope,
  encryptBackupEnvelope,
  EncryptedBackupEnvelope,
} from '../utils/cryptoBackup';
import { parseUniversalProgram } from '../engine/parser';
import { computeAcwrReport } from '../engine/acwrEngine';
import { buildCycleCsvString } from '../utils/cycleReportExport';
import { FullBackupPayload, NutritionDayRecord, WorkoutSessionRecord } from '../types';

type WorkerRequest =
  | { id: number; type: 'encryptBackup'; payload: FullBackupPayload; passphrase: string }
  | { id: number; type: 'decryptBackup'; envelope: EncryptedBackupEnvelope; passphrase: string }
  | { id: number; type: 'parseProgram'; rawText: string }
  | { id: number; type: 'computeAcwr'; sessions: WorkoutSessionRecord[]; todayTonnageKg: number }
  | { id: number; type: 'buildCsv'; sessions: WorkoutSessionRecord[]; nutritionDays: NutritionDayRecord[] };

interface MinimalWorkerScope {
  onmessage: ((ev: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: unknown) => void;
}

const scope = self as unknown as MinimalWorkerScope;

scope.onmessage = async (ev: MessageEvent<WorkerRequest>) => {
  const msg = ev.data;
  if (!msg || typeof msg.id !== 'number') return;
  const taskId = msg.id;

  try {
    if (msg.type === 'encryptBackup') {
      const result = await encryptBackupEnvelope(msg.payload, msg.passphrase);
      scope.postMessage({ id: taskId, ok: true, result });
      return;
    }
    if (msg.type === 'decryptBackup') {
      const result = await decryptBackupEnvelope(msg.envelope, msg.passphrase);
      scope.postMessage({ id: taskId, ok: true, result });
      return;
    }
    if (msg.type === 'parseProgram') {
      const result = parseUniversalProgram(msg.rawText);
      scope.postMessage({ id: taskId, ok: true, result });
      return;
    }
    if (msg.type === 'computeAcwr') {
      const result = computeAcwrReport(msg.sessions, msg.todayTonnageKg);
      scope.postMessage({ id: taskId, ok: true, result });
      return;
    }
    if (msg.type === 'buildCsv') {
      const result = buildCycleCsvString(msg.sessions, msg.nutritionDays);
      scope.postMessage({ id: taskId, ok: true, result });
      return;
    }
    scope.postMessage({ id: taskId, ok: false, error: 'Unknown worker task' });
  } catch (err) {
    scope.postMessage({
      id: taskId,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
