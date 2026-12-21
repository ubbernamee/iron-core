import type { WinterModeLevel } from '../types';

export type { WinterModeLevel };

export function resolveWinterModeLevel(settings: {
  winterMode?: boolean;
  winterModeLevel?: WinterModeLevel;
}): WinterModeLevel {
  if (
    settings.winterModeLevel === 'off' ||
    settings.winterModeLevel === 'light' ||
    settings.winterModeLevel === 'full'
  ) {
    return settings.winterModeLevel;
  }
  return settings.winterMode === false ? 'off' : 'full';
}

export function getWinterDaysRemaining(now: Date = new Date()): number | null {
  const month = now.getMonth();
  const year = now.getFullYear();
  if (month === 11) {
    const nextJan1 = new Date(year + 1, 0, 1);
    return Math.max(0, Math.ceil((nextJan1.getTime() - now.getTime()) / 86_400_000));
  }
  if (month === 0 || month === 1) {
    const march1 = new Date(year, 2, 1);
    return Math.max(0, Math.ceil((march1.getTime() - now.getTime()) / 86_400_000));
  }
  return null;
}

export interface WinterSeasonMilestone {
  tier: 0 | 1 | 2 | 3 | 4;
  label: string;
}

export function getWinterSeasonMilestone(pct: number): WinterSeasonMilestone {
  if (pct >= 100) return { tier: 4, label: 'Кристалл · 100%' };
  if (pct >= 75) return { tier: 3, label: 'Ледник · 75%' };
  if (pct >= 50) return { tier: 2, label: 'Мороз · 50%' };
  if (pct >= 25) return { tier: 1, label: 'Иней · 25%' };
  return { tier: 0, label: 'Старт сезона' };
}

export function triggerWinterSnowball(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ironcore:throw-snowball'));
  }
}

export function triggerNewYearFirework(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ironcore:ny-firework'));
  }
}

export function triggerWinterFrostBurst(x?: number, y?: number): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ironcore:frost-burst', { detail: { x, y } }));
  }
}

export function notifyWinter3DInteraction(active: boolean): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ironcore:3d-interact', { detail: { active } }));
  }
}
