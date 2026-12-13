import { ExerciseConfig, MuscleGroupId, WorkoutSessionRecord } from '../types';
import { ACCENT_PRESETS, AccentPreset, VisualTheme } from './appHelpers';

export interface StoryCard9x16Params {
  period: 'month' | 'year';
  athleteName: string;
  sbdTotal: number;
  dotsScore: number;
  exercises: ExerciseConfig[];
  sessions: WorkoutSessionRecord[];
  visualTheme: VisualTheme;
  accentPreset: AccentPreset;
  winterMode?: boolean;
}

const MUSCLE_LABELS: Record<MuscleGroupId, string> = {
  chest: 'Грудь',
  front_delts: 'Передние дельты',
  side_delts: 'Средние дельты',
  rear_delts: 'Задние дельты',
  triceps: 'Трицепс',
  biceps: 'Бицепс',
  lats: 'Широчайшие',
  upper_back: 'Верх спины',
  lower_back: 'Поясница',
  quads: 'Квадрицепсы',
  hamstrings: 'Бицепс бедра',
  glutes: 'Ягодицы',
  calves: 'Икры',
  core: 'Пресс и кор',
};

export async function generateStoryCard9x16Blob(params: StoryCard9x16Params): Promise<Blob | null> {
  const { period, athleteName, sbdTotal, dotsScore, exercises, sessions, visualTheme, accentPreset, winterMode = false } = params;

  const now = new Date();
  const cutoff = new Date(now);
  if (period === 'month') cutoff.setDate(cutoff.getDate() - 30);
  else cutoff.setFullYear(cutoff.getFullYear() - 1);

  const filtered = sessions.filter((s) => {
    const d = new Date(s.date);
    return !Number.isNaN(d.getTime()) && d >= cutoff;
  });

  const totalTonnage = filtered.reduce((sum, s) => sum + (s.tonnageKg || 0), 0);
  const totalSets = filtered.reduce((sum, s) => sum + (s.completedSets || 0), 0);
  const sessionsCount = filtered.length;

  // Aggregate muscle load
  const muscleTotals: Record<string, number> = {};
  filtered.forEach((s) => {
    if (!s.muscleLoad) return;
    Object.entries(s.muscleLoad).forEach(([k, v]) => {
      muscleTotals[k] = (muscleTotals[k] || 0) + (Number(v) || 0);
    });
  });

  const topMuscles = Object.entries(muscleTotals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  const maxMuscle = topMuscles[0]?.[1] || 1;

  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const isLight = visualTheme === 'luma-light';
  const bg = isLight ? '#F2F2F0' : visualTheme === 'ios-dark' ? '#000000' : '#0E1014';
  const cardBg = isLight ? '#FFFFFF' : '#161920';
  const ink = isLight ? '#111214' : '#F4F5F7';
  const muted = isLight ? '#6B7280' : '#8B93A1';
  const border = isLight ? 'rgba(17,18,20,0.09)' : 'rgba(255,255,255,0.09)';

  const presetObj = ACCENT_PRESETS.find((p) => p.id === accentPreset);
  const accent = isLight ? '#E54826' : visualTheme === 'ios-dark' ? '#FF5A1F' : presetObj?.hex || '#C8F550';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1080, 1920);

  // Subtle top studio spotlight
  const spot = ctx.createRadialGradient(540, 120, 40, 540, 260, 820);
  spot.addColorStop(0, isLight ? 'rgba(255,255,255,0.9)' : 'rgba(200,245,80,0.09)');
  spot.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, 1080, 1920);

  // Frame border
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(48, 56, 984, 1808, 44);
  ctx.stroke();

  // Header brand
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(96, 126, 16, 36, 4);
  ctx.fill();

  ctx.fillStyle = ink;
  ctx.font = '800 32px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('IRON CORE', 130, 155);

  ctx.fillStyle = muted;
  ctx.font = '600 24px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(period === 'month' ? 'ИТОГИ · 30 ДНЕЙ' : 'ИТОГИ · ГОД', 984, 155);
  ctx.textAlign = 'left';

  // Athlete Title
  ctx.fillStyle = ink;
  ctx.font = '700 58px Inter, -apple-system, sans-serif';
  ctx.fillText(athleteName || 'Атлет', 96, 265);

  ctx.fillStyle = muted;
  ctx.font = '500 26px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`SBD ${sbdTotal} КГ  ·  DOTS ${dotsScore}`, 96, 316);

  // Hero Tonnage Block
  ctx.fillStyle = cardBg;
  ctx.beginPath();
  ctx.roundRect(96, 376, 888, 280, 32);
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.stroke();

  ctx.fillStyle = muted;
  ctx.font = '600 22px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('СУММАРНЫЙ ТОННАЖ', 142, 438);

  ctx.fillStyle = accent;
  ctx.font = '800 108px "JetBrains Mono", ui-monospace, monospace';
  const tonnageStr = totalTonnage >= 1000 ? `${(totalTonnage / 1000).toFixed(1)} Т` : `${totalTonnage} КГ`;
  ctx.fillText(tonnageStr, 142, 562);

  ctx.fillStyle = muted;
  ctx.font = '500 24px Inter, -apple-system, sans-serif';
  ctx.fillText(`${totalTonnage.toLocaleString('ru-RU')} кг поднятого железа`, 142, 616);

  // 2-Column Stats Row
  const drawMiniCard = (x: number, y: number, w: number, h: number, label: string, val: string) => {
    ctx.fillStyle = cardBg;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 28);
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.stroke();

    ctx.fillStyle = muted;
    ctx.font = '600 20px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(label, x + 36, y + 54);

    ctx.fillStyle = ink;
    ctx.font = '800 64px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(val, x + 36, y + 136);
  };

  drawMiniCard(96, 690, 428, 178, 'ТРЕНИРОВОК', String(sessionsCount));
  drawMiniCard(556, 690, 428, 178, 'ПОДХОДОВ', String(totalSets));

  // SBD Breakdown
  ctx.fillStyle = cardBg;
  ctx.beginPath();
  ctx.roundRect(96, 902, 888, 248, 32);
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.stroke();

  ctx.fillStyle = muted;
  ctx.font = '600 22px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('БАЗОВЫЕ 1ПМ', 142, 962);

  const squat = exercises.find((e) => e.id === 'squat')?.oneRepMax || 0;
  const bench = exercises.find((e) => e.id === 'bench')?.oneRepMax || 0;
  const deadlift = exercises.find((e) => e.id === 'deadlift')?.oneRepMax || 0;
  const lifts = [
    { label: 'ПРИСЕД', val: squat },
    { label: 'ЖИМ', val: bench },
    { label: 'ТЯГА', val: deadlift },
  ];
  lifts.forEach((lf, idx) => {
    const cx = 142 + idx * 282;
    ctx.fillStyle = muted;
    ctx.font = '600 20px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(lf.label, cx, 1022);
    ctx.fillStyle = ink;
    ctx.font = '800 54px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(`${lf.val}`, cx, 1094);
  });

  // Top Worked Muscle Groups
  ctx.fillStyle = cardBg;
  ctx.beginPath();
  ctx.roundRect(96, 1184, 888, 430, 32);
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.stroke();

  ctx.fillStyle = muted;
  ctx.font = '600 22px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('ГЛАВНЫЕ МЫШЕЧНЫЕ ГРУППЫ', 142, 1246);

  if (topMuscles.length === 0) {
    ctx.fillStyle = muted;
    ctx.font = '500 26px Inter, -apple-system, sans-serif';
    ctx.fillText('Закрой тренировки — здесь появится профиль нагрузки', 142, 1340);
  } else {
    topMuscles.forEach(([mKey, val], idx) => {
      const y = 1304 + idx * 74;
      const label = MUSCLE_LABELS[mKey as MuscleGroupId] || mKey;
      const ratio = Math.max(0.08, Math.min(1, val / maxMuscle));

      ctx.fillStyle = ink;
      ctx.font = '600 26px Inter, -apple-system, sans-serif';
      ctx.fillText(label, 142, y);

      ctx.fillStyle = isLight ? 'rgba(17,18,20,0.08)' : 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.roundRect(142, y + 16, 796, 14, 7);
      ctx.fill();

      ctx.fillStyle = idx === 0 ? accent : ink;
      ctx.beginPath();
      ctx.roundRect(142, y + 16, Math.round(796 * ratio), 14, 7);
      ctx.fill();
    });
  }

  // Footer
  ctx.fillStyle = muted;
  ctx.font = '600 22px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(now.toLocaleDateString('ru-RU'), 96, 1796);
  ctx.textAlign = 'right';
  ctx.fillText('IRON CORE · 5.0', 984, 1796);
  ctx.textAlign = 'left';

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}

export async function shareOrDownloadStory9x16(params: StoryCard9x16Params): Promise<boolean> {
  const blob = await generateStoryCard9x16Blob(params);
  if (!blob) return false;
  const filename = `iron-core-${params.period}-story.png`;
  const file = new File([blob], filename, { type: 'image/png' });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        title: 'IRON CORE · Итоги',
        files: [file],
      });
      return true;
    } catch {
      // Fall through to direct download if user cancels or share fails
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}
