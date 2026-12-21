import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EYE_STRIP_UV_TOP_DOWN,
  GAZE_MAX_X,
  GAZE_MAX_Y,
  ONBOARDING_EYE_GEOMETRY,
  ONBOARDING_HEIGHT_KEY,
  ONBOARDING_TOUR_KEY,
  QUICK_TOUR_STEP_IDS,
  TOUR_CHAPTERS,
  TOUR_SKIP_TOAST_MESSAGE,
  TOUR_STEPS,
  clampGazeVector,
  computeGuideOffset,
  computeInitialEyeState,
  computeSpotlightRect,
  computeTooltipPosition,
  getOnboardingAssetPaths,
  getOnboardingHeightCm,
  getTourSteps,
  hasCompletedOnboardingTour,
  markOnboardingTourCompleted,
  nextBlinkIntervalSec,
  resetOnboardingTour,
  saveOnboardingHeightCm,
  shouldUseDepthFallback,
} from '../utils/onboardingTour';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

describe('onboardingTour helpers', () => {
  const mem = createMemoryStorage();

  beforeEach(() => {
    mem.clear();
    vi.stubGlobal('localStorage', mem);
  });

  it('defines 4 chapters and 9 unique ordered steps in full mode', () => {
    expect(TOUR_CHAPTERS.map((c) => c.label)).toEqual([
      '01 · ЗАЛ',
      '02 · ПИТАНИЕ',
      '03 · ПРОГРЕСС',
      '04 · СИСТЕМА',
    ]);
    const fullSteps = getTourSteps('full');
    expect(fullSteps).toHaveLength(9);
    expect(fullSteps).toBe(TOUR_STEPS);

    const ids = new Set(fullSteps.map((s) => s.id));
    expect(ids.size).toBe(9);

    const selectors = new Set(fullSteps.map((s) => s.selector));
    expect(selectors.size).toBe(9);
    expect(fullSteps.every((s) => s.selector.startsWith('[data-tour="'))).toBe(true);

    expect(fullSteps.filter((s) => s.chapterId === 'gym')).toHaveLength(3);
    expect(fullSteps.filter((s) => s.chapterId === 'nutrition')).toHaveLength(2);
    expect(fullSteps.filter((s) => s.chapterId === 'progress')).toHaveLength(2);
    expect(fullSteps.filter((s) => s.chapterId === 'system')).toHaveLength(2);

    expect(fullSteps[3].tab).toBe('fridge');
    expect(fullSteps[4].tab).toBe('fridge');
    expect(fullSteps[5].tab).toBe('calc');
    expect(fullSteps[6].tab).toBe('calc');
  });

  it('returns 4 main screens in quick tour mode', () => {
    const quickSteps = getTourSteps('quick');
    expect(quickSteps).toHaveLength(4);
    expect(quickSteps.map((s) => s.id)).toEqual([...QUICK_TOUR_STEP_IDS]);
    expect(quickSteps.map((s) => s.chapterId)).toEqual(['gym', 'nutrition', 'progress', 'system']);
  });

  it('supports bounded Back/Next navigation indices across full and quick modes', () => {
    for (const mode of ['full', 'quick'] as const) {
      const steps = getTourSteps(mode);
      let idx = 0;
      idx = Math.max(0, idx - 1);
      expect(idx).toBe(0);
      idx = Math.min(steps.length - 1, idx + 1);
      expect(idx).toBe(1);
      idx = steps.length - 1;
      idx = Math.min(steps.length - 1, idx + 1);
      expect(idx).toBe(steps.length - 1);
      idx = Math.max(0, idx - 1);
      expect(idx).toBe(steps.length - 2);
    }
  });

  it('persists and resets onboarding tour completion flag and exposes skip toast message', () => {
    expect(hasCompletedOnboardingTour()).toBe(false);
    markOnboardingTourCompleted();
    expect(mem.getItem(ONBOARDING_TOUR_KEY)).toBe('1');
    expect(hasCompletedOnboardingTour()).toBe(true);
    resetOnboardingTour();
    expect(hasCompletedOnboardingTour()).toBe(false);
    expect(TOUR_SKIP_TOAST_MESSAGE).toBe('Инструктаж всегда можно открыть в Настройках');
  });

  it('clamps and persists optional height without modifying profile schema', () => {
    expect(getOnboardingHeightCm(178)).toBe(178);
    saveOnboardingHeightCm(184.4);
    expect(mem.getItem(ONBOARDING_HEIGHT_KEY)).toBe('184');
    expect(getOnboardingHeightCm(178)).toBe(184);

    saveOnboardingHeightCm(90);
    expect(getOnboardingHeightCm(178)).toBe(130);
    saveOnboardingHeightCm(280);
    expect(getOnboardingHeightCm(178)).toBe(230);
  });

  it('returns correct relative webp paths for male and female busts', () => {
    expect(getOnboardingAssetPaths('male')).toEqual({
      colorUrl: './onboarding/bust-male.webp',
      depthUrl: './onboarding/bust-male-depth.webp',
      eyesUrl: './onboarding/bust-male-eyes.webp',
    });
    expect(getOnboardingAssetPaths('female')).toEqual({
      colorUrl: './onboarding/bust-female.webp',
      depthUrl: './onboarding/bust-female-depth.webp',
      eyesUrl: './onboarding/bust-female-eyes.webp',
    });
  });

  it('defines exact living eye coordinates contained inside the top-down eye strip', () => {
    const [x0, y0, x1, y1] = EYE_STRIP_UV_TOP_DOWN;
    expect([x0, y0, x1, y1]).toEqual([0.29464, 0.29481, 0.6875, 0.41206]);

    for (const gender of ['male', 'female'] as const) {
      const pair = ONBOARDING_EYE_GEOMETRY[gender];
      for (const eye of [pair.left, pair.right]) {
        expect(eye.cx - eye.rx).toBeGreaterThanOrEqual(x0);
        expect(eye.cx + eye.rx).toBeLessThanOrEqual(x1);
        expect(eye.cy - eye.ry).toBeGreaterThanOrEqual(y0);
        expect(eye.cy + eye.ry).toBeLessThanOrEqual(y1);
      }
    }
  });

  it('clamps gaze vector safely and guards reduced-motion initial eye state', () => {
    expect(GAZE_MAX_X).toBe(0.003);
    expect(GAZE_MAX_Y).toBe(0.0018);
    expect(clampGazeVector(0.5, -0.5)).toEqual({ x: GAZE_MAX_X, y: -GAZE_MAX_Y });
    expect(clampGazeVector(-0.5, 0.5)).toEqual({ x: -GAZE_MAX_X, y: GAZE_MAX_Y });
    expect(clampGazeVector(Number.NaN, Number.POSITIVE_INFINITY)).toEqual({ x: 0, y: 0 });
    expect(clampGazeVector(0.0015, -0.0009)).toEqual({ x: 0.0015, y: -0.0009 });

    expect(computeInitialEyeState(false)).toEqual({
      eyeOpen: 0,
      gazeX: 0,
      gazeY: 0,
      allowBlink: true,
      allowMicroMotion: true,
    });
    expect(computeInitialEyeState(true)).toEqual({
      eyeOpen: 1,
      gazeX: 0,
      gazeY: 0,
      allowBlink: false,
      allowMicroMotion: false,
    });

    for (let seed = 1337; seed < 1350; seed++) {
      const interval = nextBlinkIntervalSec(seed);
      expect(interval).toBeGreaterThanOrEqual(5.0);
      expect(interval).toBeLessThanOrEqual(8.0);
    }
  });

  it('activates procedural fallback when WebGL is missing, lost, or assets are unavailable', () => {
    expect(shouldUseDepthFallback({ webglSupported: true, contextLost: false, assetsReady: true })).toBe(false);
    expect(shouldUseDepthFallback({ webglSupported: false, contextLost: false, assetsReady: true })).toBe(true);
    expect(shouldUseDepthFallback({ webglSupported: true, contextLost: true, assetsReady: true })).toBe(true);
    expect(shouldUseDepthFallback({ webglSupported: true, contextLost: false, assetsReady: false })).toBe(true);
  });

  it('clamps spotlight cutout and tooltip card inside 390x844 mobile viewport with safe-area', () => {
    const topTarget = computeSpotlightRect({ left: 320, top: 8, width: 64, height: 36 }, 390, 844, 8);
    expect(topTarget.x).toBeGreaterThanOrEqual(4);
    expect(topTarget.y).toBeGreaterThanOrEqual(4);
    expect(topTarget.x + topTarget.width).toBeLessThanOrEqual(386);

    const tipBelow = computeTooltipPosition(topTarget, 390, 844, 192, 59, 34);
    expect(tipBelow.left).toBeGreaterThanOrEqual(16);
    expect(tipBelow.left + tipBelow.width).toBeLessThanOrEqual(374);
    expect(tipBelow.top).toBeGreaterThanOrEqual(67);
    expect(tipBelow.top + 192).toBeLessThanOrEqual(844 - 34);
    expect(tipBelow.placement).toBe('bottom');

    const bottomTarget = computeSpotlightRect({ left: 140, top: 760, width: 110, height: 56 }, 390, 844, 6);
    const tipAbove = computeTooltipPosition(bottomTarget, 390, 844, 192, 59, 34);
    expect(tipAbove.placement).toBe('top');
    expect(tipAbove.top).toBeGreaterThanOrEqual(67);
    expect(tipAbove.top + 192).toBeLessThan(bottomTarget.y);
  });

  it('falls back to a centered card when the DOM anchor is temporarily missing', () => {
    const fallback = computeTooltipPosition(null, 390, 844, 192, 59, 34);
    expect(fallback.placement).toBe('center');
    expect(fallback.left).toBe(16);
    expect(fallback.width).toBe(358);
    expect(fallback.top).toBeGreaterThan(250);
    expect(fallback.top).toBeLessThan(400);
  });

  it('computes subtle 2D guide avatar offset clamped to +-3px toward target', () => {
    const target = { x: 20, y: 20, width: 80, height: 40 };
    const pos = { left: 16, top: 300, width: 358, placement: 'center' as const };
    const offset = computeGuideOffset(target, pos, 192);
    expect(Math.abs(offset.x)).toBeLessThanOrEqual(3);
    expect(Math.abs(offset.y)).toBeLessThanOrEqual(3);
    expect(offset.y).toBeLessThan(0);

    expect(computeGuideOffset(null, pos, 192)).toEqual({ x: 0, y: 0 });
  });
});
