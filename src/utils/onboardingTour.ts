export const ONBOARDING_TOUR_KEY = 'ic_onboarding_tour_done';
export const ONBOARDING_HEIGHT_KEY = 'ic_onboarding_height_cm';

export type OnboardingGender = 'male' | 'female';
export type OnboardingTourTabId = 'workout' | 'fridge' | 'calc';

export interface OnboardingTourStep {
  id: 'workout' | 'island' | 'kitchen' | 'analytics' | 'settings';
  tab: OnboardingTourTabId;
  selector: string;
  fallbackSelector?: string;
  title: string;
  body: string;
  preferredPlacement?: 'top' | 'bottom';
  padding?: number;
  radius?: number;
}

export const TOUR_STEPS: readonly OnboardingTourStep[] = [
  {
    id: 'workout',
    tab: 'workout',
    selector: '[data-tour="workout-card"]',
    fallbackSelector: '[data-tour="tab-workout"]',
    title: 'Тренировка и веса',
    body: 'Рабочие веса и кнопка «Блины и 3D» автоматически считаются от твоего 1ПМ.',
    preferredPlacement: 'bottom',
    padding: 6,
    radius: 18,
  },
  {
    id: 'island',
    tab: 'workout',
    selector: '[data-tour="dynamic-island"]',
    fallbackSelector: '[data-tour="gym-focus-btn"]',
    title: 'Островок и Режим зала',
    body: 'Dynamic Island и «Режим зала» ведут активный подход и таймер отдыха.',
    preferredPlacement: 'bottom',
    padding: 8,
    radius: 26,
  },
  {
    id: 'kitchen',
    tab: 'fridge',
    selector: '[data-tour="tab-fridge"]',
    title: 'Питание и вода',
    body: 'В разделе «Кухня» — норма КБЖУ, быстрый учёт воды и приёмов пищи.',
    preferredPlacement: 'top',
    padding: 6,
    radius: 20,
  },
  {
    id: 'analytics',
    tab: 'calc',
    selector: '[data-tour="tab-calc"]',
    title: 'Прогресс и 3D-тело',
    body: 'В разделе «1ПМ» — карта мышц, история рекордов и сезонная цель.',
    preferredPlacement: 'top',
    padding: 6,
    radius: 20,
  },
  {
    id: 'settings',
    tab: 'workout',
    selector: '[data-tour="settings-btn"]',
    title: 'Настройки и Co-op',
    body: 'Темы, зимний режим, облачная копия и совместный зал — всё здесь.',
    preferredPlacement: 'bottom',
    padding: 8,
    radius: 999,
  },
];

export function hasCompletedOnboardingTour(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(ONBOARDING_TOUR_KEY) === '1';
  } catch {
    return false;
  }
}

export function markOnboardingTourCompleted(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ONBOARDING_TOUR_KEY, '1');
    }
  } catch {
    // ignore storage errors
  }
}

export function resetOnboardingTour(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(ONBOARDING_TOUR_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getOnboardingHeightCm(fallback = 178): number {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = Number(localStorage.getItem(ONBOARDING_HEIGHT_KEY));
    if (Number.isFinite(raw) && raw >= 130 && raw <= 230) {
      return Math.round(raw);
    }
  } catch {
    // ignore storage errors
  }
  return fallback;
}

export function saveOnboardingHeightCm(heightCm: number): void {
  if (!Number.isFinite(heightCm)) return;
  const clamped = Math.max(130, Math.min(230, Math.round(heightCm)));
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ONBOARDING_HEIGHT_KEY, String(clamped));
    }
  } catch {
    // ignore storage errors
  }
}

export function getOnboardingAssetPaths(gender: OnboardingGender): {
  colorUrl: string;
  depthUrl: string;
} {
  return gender === 'female'
    ? {
        colorUrl: './onboarding/bust-female.webp',
        depthUrl: './onboarding/bust-female-depth.webp',
      }
    : {
        colorUrl: './onboarding/bust-male.webp',
        depthUrl: './onboarding/bust-male-depth.webp',
      };
}

export interface DepthFallbackParams {
  webglSupported: boolean;
  contextLost: boolean;
  assetsReady: boolean;
}

export function shouldUseDepthFallback(params: DepthFallbackParams): boolean {
  return !params.webglSupported || params.contextLost || !params.assetsReady;
}

export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ClampedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function computeSpotlightRect(
  rect: RectLike,
  viewportW: number,
  viewportH: number,
  padding = 6
): ClampedRect {
  const safeW = Math.max(1, viewportW);
  const safeH = Math.max(1, viewportH);
  const x = Math.max(4, rect.left - padding);
  const y = Math.max(4, rect.top - padding);
  const maxWidth = Math.max(24, safeW - x - 4);
  const maxHeight = Math.max(24, safeH - y - 4);
  return {
    x,
    y,
    width: Math.min(maxWidth, Math.max(24, rect.width + padding * 2)),
    height: Math.min(maxHeight, Math.max(24, rect.height + padding * 2)),
  };
}

export interface TooltipPosition {
  left: number;
  top: number;
  width: number;
  placement: 'top' | 'bottom';
}

export function computeTooltipPosition(
  target: ClampedRect | null,
  viewportW: number,
  viewportH: number,
  cardHeight = 168,
  safeTop = 12,
  safeBottom = 16
): TooltipPosition {
  const sideMargin = 16;
  const width = Math.min(358, Math.max(260, viewportW - sideMargin * 2));
  const minTop = Math.max(12, safeTop + 8);
  const maxTop = Math.max(minTop, viewportH - cardHeight - Math.max(12, safeBottom));

  if (!target) {
    return {
      left: Math.round((viewportW - width) / 2),
      top: Math.round(maxTop),
      width,
      placement: 'top',
    };
  }

  const targetCenterX = target.x + target.width / 2;
  const rawLeft = targetCenterX - width / 2;
  const left = Math.round(Math.max(sideMargin, Math.min(viewportW - width - sideMargin, rawLeft)));

  const gap = 14;
  const spaceBelow = viewportH - (target.y + target.height) - safeBottom;
  const spaceAbove = target.y - safeTop;

  let placement: 'top' | 'bottom' = 'bottom';
  let top = target.y + target.height + gap;

  if (spaceBelow < cardHeight + gap && spaceAbove >= cardHeight + gap) {
    placement = 'top';
    top = target.y - cardHeight - gap;
  } else if (spaceBelow < cardHeight + gap && spaceAbove > spaceBelow) {
    placement = 'top';
    top = target.y - cardHeight - gap;
  }

  return {
    left,
    top: Math.round(Math.max(minTop, Math.min(maxTop, top))),
    width,
    placement,
  };
}
