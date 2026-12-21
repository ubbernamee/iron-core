import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ONBOARDING_HEIGHT_KEY,
  ONBOARDING_TOUR_KEY,
  TOUR_STEPS,
  computeSpotlightRect,
  computeTooltipPosition,
  getOnboardingAssetPaths,
  getOnboardingHeightCm,
  hasCompletedOnboardingTour,
  markOnboardingTourCompleted,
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

  it('defines 5 ordered spotlight steps with valid tabs and selectors', () => {
    expect(TOUR_STEPS).toHaveLength(5);
    expect(TOUR_STEPS.map((s) => s.id)).toEqual([
      'workout',
      'island',
      'kitchen',
      'analytics',
      'settings',
    ]);
    expect(TOUR_STEPS.every((s) => s.selector.startsWith('[data-tour='))).toBe(true);
    expect(TOUR_STEPS[2].tab).toBe('fridge');
    expect(TOUR_STEPS[3].tab).toBe('calc');
  });

  it('persists and resets onboarding tour completion flag in localStorage', () => {
    expect(hasCompletedOnboardingTour()).toBe(false);
    markOnboardingTourCompleted();
    expect(mem.getItem(ONBOARDING_TOUR_KEY)).toBe('1');
    expect(hasCompletedOnboardingTour()).toBe(true);
    resetOnboardingTour();
    expect(hasCompletedOnboardingTour()).toBe(false);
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
    });
    expect(getOnboardingAssetPaths('female')).toEqual({
      colorUrl: './onboarding/bust-female.webp',
      depthUrl: './onboarding/bust-female-depth.webp',
    });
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

    const tipBelow = computeTooltipPosition(topTarget, 390, 844, 170, 48, 28);
    expect(tipBelow.left).toBeGreaterThanOrEqual(16);
    expect(tipBelow.left + tipBelow.width).toBeLessThanOrEqual(374);
    expect(tipBelow.top).toBeGreaterThanOrEqual(56);
    expect(tipBelow.top + 170).toBeLessThanOrEqual(844 - 28);
    expect(tipBelow.placement).toBe('bottom');

    const bottomTarget = computeSpotlightRect({ left: 140, top: 760, width: 110, height: 56 }, 390, 844, 6);
    const tipAbove = computeTooltipPosition(bottomTarget, 390, 844, 170, 48, 28);
    expect(tipAbove.placement).toBe('top');
    expect(tipAbove.top).toBeGreaterThanOrEqual(56);
    expect(tipAbove.top + 170).toBeLessThan(bottomTarget.y);
  });
});
