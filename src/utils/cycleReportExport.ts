/**
 * IRON CORE 8.0 — Swiss Typographic Cycle Report (Print/PDF) & Raw CSV Exporter
 */

import { ExerciseConfig, NutritionDayRecord, WorkoutSessionRecord } from '../types';
import { AcwrReport } from '../engine/acwrEngine';

export interface CycleReportInput {
  athleteName: string;
  bodyweightKg: number;
  sbdTotal: number;
  dotsScore: number;
  exercises: ExerciseConfig[];
  workoutSessions: WorkoutSessionRecord[];
  nutritionDays: NutritionDayRecord[];
  acwr: AcwrReport | null;
  avgRestSec: number | null;
}

export function escapeCsvCell(val: string | number | null | undefined): string {
  const raw = String(val ?? '');
  const trimmedStart = raw.replace(/^\s+/, '');
  const isFormulaStart =
    /^[=+@\t\r]/.test(raw) ||
    /^[=+@]/.test(trimmedStart) ||
    ((raw.startsWith('-') || trimmedStart.startsWith('-')) &&
      !/^-?\d+(?:[.,]\d+)?$/.test(trimmedStart));
  const s = isFormulaStart ? `'${raw}` : raw;
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Pure RFC-4180 CSV generator (also callable inside Web Worker).
 */
export function buildCycleCsvString(
  sessions: WorkoutSessionRecord[],
  nutritionDays: NutritionDayRecord[]
): string {
  const rows: string[] = [
    'type,date,program_or_slot,title,tonnage_kg,completed_sets,total_sets,kcal,protein_g,fat_g,carbs_g,bodyweight_kg',
  ];

  for (const s of sessions) {
    rows.push(
      [
        'workout',
        s.date,
        s.programTitle,
        s.dayTitle,
        Math.round(s.tonnageKg || 0),
        s.completedSets,
        s.totalSets,
        '',
        '',
        '',
        '',
        '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const n of nutritionDays) {
    rows.push(
      [
        'nutrition',
        n.date,
        n.dayType,
        'Дневник питания',
        '',
        '',
        '',
        Math.round(n.kcal || 0),
        Math.round(n.p || 0),
        Math.round(n.f || 0),
        Math.round(n.c || 0),
        n.bodyweight || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return '\uFEFF' + rows.join('\r\n');
}

export function downloadTextFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Opens a clean Braun/Swiss typographic cycle report ready for native iOS Share -> Save as PDF.
 */
export function openPrintableCycleReport(input: CycleReportInput): void {
  const totalTonnage = input.workoutSessions.reduce((sum, s) => sum + (s.tonnageKg || 0), 0);
  const restLabel = input.avgRestSec
    ? `${Math.floor(input.avgRestSec / 60)}:${String(input.avgRestSec % 60).padStart(2, '0')}`
    : '—';

  const exerciseRows = input.exercises
    .map(
      (ex) => `
      <tr>
        <td>${escapeHtml(ex.name)}</td>
        <td class="num">${ex.oneRepMax} кг</td>
        <td class="num">${ex.barbellWeight} кг</td>
      </tr>`
    )
    .join('');

  const sessionRows = input.workoutSessions
    .slice(0, 20)
    .map(
      (s) => `
      <tr>
        <td class="mono">${escapeHtml(s.date)}</td>
        <td>${escapeHtml(s.programTitle)} · ${escapeHtml(s.dayTitle)}</td>
        <td class="num">${s.completedSets}/${s.totalSets}</td>
        <td class="num">${Math.round(s.tonnageKg || 0)} кг</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8" />
<title>IRON CORE · Отчёт цикла</title>
<style>
  @page { size: A4; margin: 16mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Inter", sans-serif; color: #111214; background: #fff; margin: 0; padding: 24px; line-height: 1.45; }
  .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #111214; padding-bottom: 12px; margin-bottom: 20px; }
  .brand { font-size: 11px; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase; color: #666; }
  h1 { font-size: 24px; margin: 4px 0 0; letter-spacing: -0.03em; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 22px; }
  .kpi { border: 1px solid #d4d6db; border-radius: 10px; padding: 12px; }
  .kpi-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #666; }
  .kpi-val { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 20px; font-weight: 700; margin-top: 4px; }
  h2 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.12em; color: #555; margin: 20px 0 8px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { padding: 7px 8px; border-bottom: 1px solid #e5e7eb; text-align: left; }
  th { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #666; background: #f8f9fa; }
  .num, .mono { font-family: ui-monospace, SFMono-Regular, monospace; }
  .num { text-align: right; font-weight: 600; }
  .footer { margin-top: 26px; font-size: 10px; color: #777; display: flex; justify-content: space-between; border-top: 1px solid #e5e7eb; padding-top: 10px; }
  .print-btn { padding: 8px 14px; background: #111214; color: #fff; border: none; border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer; }
  @media print { .print-btn { display: none; } body { padding: 0; } }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">IRON CORE · ОТЧЁТ ЦИКЛА</div>
      <h1>${escapeHtml(input.athleteName || 'Атлет')} · Сводка цикла</h1>
    </div>
    <div>
      <button class="print-btn" onclick="window.print()">Печать / PDF</button>
    </div>
  </div>

  <div class="grid">
    <div class="kpi"><div class="kpi-label">Сумма SBD</div><div class="kpi-val">${input.sbdTotal} кг</div></div>
    <div class="kpi"><div class="kpi-label">Индекс DOTS</div><div class="kpi-val">${input.dotsScore.toFixed(1)}</div></div>
    <div class="kpi"><div class="kpi-label">Усталость (7д/28д)</div><div class="kpi-val">${input.acwr ? input.acwr.ratio.toFixed(2) : '—'}</div></div>
    <div class="kpi"><div class="kpi-label">Средний отдых</div><div class="kpi-val">${restLabel}</div></div>
  </div>

  <h2>Силовой паспорт (1ПМ) · Вес тела ${input.bodyweightKg} кг</h2>
  <table>
    <thead><tr><th>Упражнение</th><th class="num">1ПМ</th><th class="num">Гриф</th></tr></thead>
    <tbody>${exerciseRows}</tbody>
  </table>

  <h2>История тренировок (всего ${input.workoutSessions.length} · ${Math.round(totalTonnage)} кг)</h2>
  <table>
    <thead><tr><th>Дата</th><th>Тренировка</th><th class="num">Подходы</th><th class="num">Тоннаж</th></tr></thead>
    <tbody>${sessionRows || '<tr><td colspan="4">Пока нет закрытых сессий</td></tr>'}</tbody>
  </table>

  <div class="footer">
    <span>Сформировано в IRON CORE</span>
    <span>${new Date().toLocaleDateString('ru-RU')}</span>
  </div>
</body>
</html>`;

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean((navigator as unknown as { standalone?: boolean }).standalone));

  if (!isStandalone && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    const w = window.open(blobUrl, '_blank', 'noopener,noreferrer');
    if (w) {
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      return;
    }
    URL.revokeObjectURL(blobUrl);
  }
  downloadTextFile(
    html,
    `ironcore_report_${new Date().toISOString().slice(0, 10)}.html`,
    'text/html;charset=utf-8'
  );
}
