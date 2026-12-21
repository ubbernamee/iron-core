import { useLayoutEffect, useRef } from 'react';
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
  if (isLight) {
    // WCAG AA contrast-calibrated accents on Braun Ceramic light surfaces
    if (preset.id === 'mono') {
      hex = '#111214';
      rgb = '17, 18, 20';
      fg = '#ffffff';
    } else if (preset.id === 'lime') {
      hex = '#d93f1f';
      rgb = '217, 63, 31';
      fg = '#ffffff';
    } else if (preset.id === 'orange') {
      hex = '#d9420e';
      rgb = '217, 66, 14';
      fg = '#ffffff';
    } else if (preset.id === 'blue') {
      hex = '#0066d6';
      rgb = '0, 102, 214';
      fg = '#ffffff';
    } else if (preset.id === 'green') {
      hex = '#15803d';
      rgb = '21, 128, 61';
      fg = '#ffffff';
    } else if (preset.id === 'rose') {
      hex = '#db2777';
      rgb = '219, 39, 119';
      fg = '#ffffff';
    } else if (preset.id === 'lavender') {
      hex = '#7c3aed';
      rgb = '124, 58, 237';
      fg = '#ffffff';
    }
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
  root.style.setProperty('--accent-hex', hex);
  root.style.setProperty('--accent-rgb', rgb);
  root.style.setProperty('--ic-accent-soft', `rgba(${rgb}, ${isLight ? 0.1 : 0.14})`);
  root.style.setProperty('--ic-accent-border', `rgba(${rgb}, ${isLight ? 0.28 : 0.34})`);

  const bg =
    safeTheme === 'luma-light'
      ? '#f2f2f0'
      : safeTheme === 'ios-dark'
      ? '#000000'
      : safeTheme === 'titanium'
      ? '#0e1114'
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
    const parsedAccent = rawAccent ? (JSON.parse(rawAccent) as AccentPreset) : 'mono';
    applyThemeTokens(parsedTheme, parsedAccent);
  } catch {
    applyThemeTokens('graphite', 'mono');
  }
}

export function useThemeSync(visualTheme: VisualTheme, accentPreset: AccentPreset): void {
  const isInitialMountRef = useRef(true);
  const transitionTimerRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    const root = typeof document !== 'undefined' ? document.documentElement : null;
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!isInitialMountRef.current && root && !reduced) {
      root.classList.add('ic-theme-transition');
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
      transitionTimerRef.current = window.setTimeout(() => {
        root.classList.remove('ic-theme-transition');
        transitionTimerRef.current = null;
      }, 260);
    }
    isInitialMountRef.current = false;

    applyThemeTokens(visualTheme, accentPreset);
    try {
      localStorage.setItem('ironcore_visual_theme_v1', JSON.stringify(visualTheme));
      localStorage.setItem('ironcore_accent_preset_v2', JSON.stringify(accentPreset));
    } catch {}

    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = null;
      }
      root?.classList.remove('ic-theme-transition');
    };
  }, [visualTheme, accentPreset]);
}
