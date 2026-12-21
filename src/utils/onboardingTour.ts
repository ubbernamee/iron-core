export const ONBOARDING_TOUR_KEY = 'ic_onboarding_tour_done';
export const ONBOARDING_HEIGHT_KEY = 'ic_onboarding_height_cm';
export const TOUR_SKIP_TOAST_MESSAGE = 'Инструктаж всегда можно открыть в Настройках';

export type OnboardingGender = 'male' | 'female';
export type OnboardingTourTabId = 'workout' | 'fridge' | 'calc';
export type OnboardingTourMode = 'full' | 'quick';
export type OnboardingTourChapterId = 'gym' | 'nutrition' | 'progress' | 'system';

export interface OnboardingTourChapter {
  id: OnboardingTourChapterId;
  label: string;
}

export const TOUR_CHAPTERS: readonly OnboardingTourChapter[] = [
  { id: 'gym', label: '01 · ЗАЛ' },
  { id: 'nutrition', label: '02 · ПИТАНИЕ' },
  { id: 'progress', label: '03 · ПРОГРЕСС' },
  { id: 'system', label: '04 · СИСТЕМА' },
];

export type OnboardingTourStepId =
  | 'workout'
  | 'plates'
  | 'island'
  | 'kitchen-hero'
  | 'kitchen-quicklog'
  | 'analytics-body3d'
  | 'analytics-records'
  | 'coop'
  | 'settings';

export interface OnboardingTourStep {
  id: OnboardingTourStepId;
  chapterId: OnboardingTourChapterId;
  chapterLabel: string;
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
    chapterId: 'gym',
    chapterLabel: '01 · ЗАЛ',
    tab: 'workout',
    selector: '[data-tour="workout-card"]',
    fallbackSelector: '[data-tour="tab-workout"]',
    title: 'Подходы и рабочие веса',
    body: 'Веса считаются от твоих 1ПМ. Тап отмечает подход и фиксирует прогресс.',
    preferredPlacement: 'bottom',
    padding: 6,
    radius: 20,
  },
  {
    id: 'plates',
    chapterId: 'gym',
    chapterLabel: '01 · ЗАЛ',
    tab: 'workout',
    selector: '[data-tour="plates-btn"]',
    fallbackSelector: '[data-tour="workout-card"]',
    title: 'Блины и 3D-штанга',
    body: 'Точная раскладка блинов на грифе и интерактивная 3D-модель для любого подхода.',
    preferredPlacement: 'bottom',
    padding: 8,
    radius: 14,
  },
  {
    id: 'island',
    chapterId: 'gym',
    chapterLabel: '01 · ЗАЛ',
    tab: 'workout',
    selector: '[data-tour="dynamic-island"]',
    fallbackSelector: '[data-tour="gym-focus-btn"]',
    title: 'Островок и Режим зала',
    body: 'Активный подход и автотаймер отдыха живут сверху. Тап раскрывает управление.',
    preferredPlacement: 'bottom',
    padding: 8,
    radius: 26,
  },
  {
    id: 'kitchen-hero',
    chapterId: 'nutrition',
    chapterLabel: '02 · ПИТАНИЕ',
    tab: 'fridge',
    selector: '[data-tour="kitchen-hero"]',
    fallbackSelector: '[data-tour="tab-fridge"]',
    title: 'Норма КБЖУ и день',
    body: 'Калории, белок и баланс дня автоматически подстраиваются под тренировку.',
    preferredPlacement: 'bottom',
    padding: 6,
    radius: 20,
  },
  {
    id: 'kitchen-quicklog',
    chapterId: 'nutrition',
    chapterLabel: '02 · ПИТАНИЕ',
    tab: 'fridge',
    selector: '[data-tour="kitchen-quicklog"]',
    fallbackSelector: '[data-tour="tab-fridge"]',
    title: 'Быстрый учёт питания',
    body: 'Добавление блюд, штрихкод, фото и добивание белка — всё в один тап.',
    preferredPlacement: 'top',
    padding: 6,
    radius: 18,
  },
  {
    id: 'analytics-body3d',
    chapterId: 'progress',
    chapterLabel: '03 · ПРОГРЕСС',
    tab: 'calc',
    selector: '[data-tour="analytics-body3d-tab"]',
    fallbackSelector: '[data-tour="tab-calc"]',
    title: '3D-карта нагрузки мышц',
    body: 'Переключайся на «3D-тело», чтобы видеть загрузку и восстановление групп мышц.',
    preferredPlacement: 'bottom',
    padding: 6,
    radius: 999,
  },
  {
    id: 'analytics-records',
    chapterId: 'progress',
    chapterLabel: '03 · ПРОГРЕСС',
    tab: 'calc',
    selector: '[data-tour="analytics-strength-card"]',
    fallbackSelector: '[data-tour="analytics-progress-tab"]',
    title: 'База 1ПМ и рекорды',
    body: 'Силовые максимумы, сумма SBD, DOTS и графики динамики по циклам.',
    preferredPlacement: 'bottom',
    padding: 6,
    radius: 18,
  },
  {
    id: 'coop',
    chapterId: 'system',
    chapterLabel: '04 · СИСТЕМА',
    tab: 'workout',
    selector: '[data-tour="coop-btn"]',
    fallbackSelector: '[data-tour="settings-btn"]',
    title: 'Co-op зал и облако',
    body: 'Совместная тренировка с напарником, одна штанга и облачная синхронизация.',
    preferredPlacement: 'bottom',
    padding: 8,
    radius: 999,
  },
  {
    id: 'settings',
    chapterId: 'system',
    chapterLabel: '04 · СИСТЕМА',
    tab: 'workout',
    selector: '[data-tour="settings-btn"]',
    title: 'Настройки и повтор тура',
    body: 'Темы, кованый карбон, зимний режим, бэкапы и повторный запуск инструктажа.',
    preferredPlacement: 'bottom',
    padding: 8,
    radius: 999,
  },
];

export const QUICK_TOUR_STEP_IDS: readonly OnboardingTourStepId[] = [
  'workout',
  'kitchen-hero',
  'analytics-body3d',
  'settings',
];

export function getTourSteps(mode: OnboardingTourMode = 'full'): readonly OnboardingTourStep[] {
  if (mode === 'quick') {
    return TOUR_STEPS.filter((step) => QUICK_TOUR_STEP_IDS.includes(step.id));
  }
  return TOUR_STEPS;
}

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

export interface OnboardingEyeEllipse {
  readonly cx: number;
  readonly cy: number;
  readonly rx: number;
  readonly ry: number;
}

export interface OnboardingEyePair {
  readonly left: OnboardingEyeEllipse;
  readonly right: OnboardingEyeEllipse;
}

// Shared eye strip bounds (352x140 px inside 896x1194 portrait) in TOP-DOWN UV (y=0 top, y=1 bottom)
export const EYE_STRIP_UV_TOP_DOWN: readonly [number, number, number, number] = [
  0.29464,
  0.29481,
  0.6875,
  0.41206,
];

export const ONBOARDING_EYE_GEOMETRY: Record<OnboardingGender, OnboardingEyePair> = {
  male: {
    left: { cx: 0.39460, cy: 0.35204, rx: 0.04911, ry: 0.02178 },
    right: { cx: 0.60495, cy: 0.35159, rx: 0.03929, ry: 0.01960 },
  },
  female: {
    left: { cx: 0.39125, cy: 0.35343, rx: 0.05033, ry: 0.02232 },
    right: { cx: 0.60601, cy: 0.35280, rx: 0.04297, ry: 0.01742 },
  },
};

export const GAZE_MAX_X = 0.0055;
export const GAZE_MAX_Y = 0.0032;

export function clampGazeVector(x: number, y: number): { x: number; y: number } {
  const safeX = Number.isFinite(x) ? x : 0;
  const safeY = Number.isFinite(y) ? y : 0;
  return {
    x: Math.max(-GAZE_MAX_X, Math.min(GAZE_MAX_X, safeX)),
    y: Math.max(-GAZE_MAX_Y, Math.min(GAZE_MAX_Y, safeY)),
  };
}

export function nextBlinkIntervalSec(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  const frac = x - Math.floor(x);
  return 5.0 + frac * 3.0;
}

export interface InitialEyeState {
  eyeOpen: number;
  gazeX: number;
  gazeY: number;
  allowBlink: boolean;
  allowMicroMotion: boolean;
}

export function computeInitialEyeState(reducedMotion: boolean): InitialEyeState {
  return {
    eyeOpen: reducedMotion ? 1 : 0,
    gazeX: 0,
    gazeY: 0,
    allowBlink: !reducedMotion,
    allowMicroMotion: !reducedMotion,
  };
}

export function getOnboardingAssetPaths(gender: OnboardingGender): {
  colorUrl: string;
  depthUrl: string;
  eyesUrl: string;
} {
  return gender === 'female'
    ? {
        colorUrl: './onboarding/bust-female.webp',
        depthUrl: './onboarding/bust-female-depth.webp',
        eyesUrl: './onboarding/bust-female-eyes.webp',
      }
    : {
        colorUrl: './onboarding/bust-male.webp',
        depthUrl: './onboarding/bust-male-depth.webp',
        eyesUrl: './onboarding/bust-male-eyes.webp',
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
  placement: 'top' | 'bottom' | 'center';
}

export function computeTooltipPosition(
  target: ClampedRect | null,
  viewportW: number,
  viewportH: number,
  cardHeight = 188,
  safeTop = 12,
  safeBottom = 16
): TooltipPosition {
  const sideMargin = 16;
  const width = Math.min(358, Math.max(260, viewportW - sideMargin * 2));
  const minTop = Math.max(12, safeTop + 8);
  const maxTop = Math.max(minTop, viewportH - cardHeight - Math.max(12, safeBottom));

  if (!target) {
    // Graceful centered fallback when anchor is temporarily absent (never cutout at 0,0)
    const centeredTop = Math.round((viewportH - cardHeight) / 2);
    return {
      left: Math.round((viewportW - width) / 2),
      top: Math.round(Math.max(minTop, Math.min(maxTop, centeredTop))),
      width,
      placement: 'center',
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

export function computeGuideOffset(
  target: ClampedRect | null,
  tooltipPos: TooltipPosition,
  cardHeight = 188
): { x: number; y: number } {
  if (!target) return { x: 0, y: 0 };
  const avatarCenterX = tooltipPos.left + 38;
  const avatarCenterY = tooltipPos.top + Math.min(cardHeight * 0.4, 42);
  const dx = target.x + target.width / 2 - avatarCenterX;
  const dy = target.y + target.height / 2 - avatarCenterY;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return { x: 0, y: 0 };
  const maxShift = 3;
  return {
    x: Number(((dx / dist) * maxShift).toFixed(2)),
    y: Number(((dy / dist) * maxShift).toFixed(2)),
  };
}
