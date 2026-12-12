import { useLayoutEffect } from 'react';
import { ACCENT_PRESETS, type AccentPreset, type VisualTheme } from '../utils/appHelpers';

export function applyThemeTokens(visualTheme: VisualTheme, accentPreset: AccentPreset): void {
  if (typeof document === 'undefined') return;
  const safeTheme: VisualTheme =
    visualTheme === 'luma-light' ||
    visualTheme === 'ios-dark' ||
    visualTheme === 'titanium' ||
    visualTheme === 'rose-quartz' ||
    visualTheme === 'lilac-velvet' ||
    visualTheme === 'graphite'
      ? visualTheme
      : 'graphite';

  const preset = ACCENT_PRESETS.find((p) => p.id === accentPreset) || ACCENT_PRESETS[0];
  const isLight = safeTheme === 'luma-light';
  const isOled = safeTheme === 'ios-dark';
  const isTitanium = safeTheme === 'titanium';

  let hex = preset.hex;
  let rgb = preset.rgb;
  let fg = preset.fg;
  if (isLight && preset.id === 'lime') {
    hex = '#e54826';
    rgb = '229, 72, 38';
    fg = '#ffffff';
  } else if (isOled && preset.id === 'lime') {
    hex = '#ff5a1f';
    rgb = '255, 90, 31';
    fg = '#ffffff';
  } else if (isTitanium && preset.id === 'lime') {
    hex = '#e2e8f0';
    rgb = '226, 232, 240';
    fg = '#0b0d11';
  } else if (safeTheme === 'rose-quartz' && preset.id === 'lime') {
    hex = '#f472b6';
    rgb = '244, 114, 182';
    fg = '#180a12';
  } else if (safeTheme === 'lilac-velvet' && preset.id === 'lime') {
    hex = '#c084fc';
    rgb = '192, 132, 252';
    fg = '#140a1e';
  }

  const root = document.documentElement;
  root.setAttribute('data-theme', safeTheme);
  root.style.setProperty('--ic-accent', hex);
  root.style.setProperty('--ic-accent-rgb', rgb);
  root.style.setProperty('--ic-accent-fg', fg);
  root.style.setProperty('--ic-accent-soft', `rgba(${rgb}, ${isLight ? 0.08 : 0.14})`);
  root.style.setProperty('--ic-accent-border', `rgba(${rgb}, ${isLight ? 0.22 : 0.34})`);

  const bg =
    safeTheme === 'luma-light'
      ? '#f2f2f0'
      : safeTheme === 'ios-dark'
      ? '#000000'
      : safeTheme === 'titanium'
      ? '#0d0f13'
      : safeTheme === 'rose-quartz'
      ? '#141016'
      : safeTheme === 'lilac-velvet'
      ? '#110f19'
      : '#0f1115';

  if (document.body) {
    document.body.style.backgroundColor = bg;
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', bg);
}

/**
 * Applies saved theme & accent synchronously before React renders so SplashScreen
 * reads the exact user palette on the very first frame (zero dark/wrong-color flash).
 */
export function initSavedThemeSync(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const rawTheme = localStorage.getItem('ironcore_visual_theme_v1');
    const rawAccent = localStorage.getItem('ironcore_accent_preset_v2');
    const parsedTheme = rawTheme ? (JSON.parse(rawTheme) as VisualTheme) : 'graphite';
    const parsedAccent = rawAccent ? (JSON.parse(rawAccent) as AccentPreset) : 'lime';
    applyThemeTokens(parsedTheme, parsedAccent);
  } catch {
    applyThemeTokens('graphite', 'lime');
  }
}

export function useThemeSync(visualTheme: VisualTheme, accentPreset: AccentPreset): void {
  useLayoutEffect(() => {
    applyThemeTokens(visualTheme, accentPreset);
    try {
      localStorage.setItem('ironcore_visual_theme_v1', JSON.stringify(visualTheme));
      localStorage.setItem('ironcore_accent_preset_v2', JSON.stringify(accentPreset));
    } catch {}
  }, [visualTheme, accentPreset]);
}
