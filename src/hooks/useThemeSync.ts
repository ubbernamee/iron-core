import { useEffect } from 'react';
import { ACCENT_PRESETS, type AccentPreset, type VisualTheme } from '../utils/appHelpers';

export function useThemeSync(visualTheme: VisualTheme, accentPreset: AccentPreset): void {
  useEffect(() => {
    const preset = ACCENT_PRESETS.find((p) => p.id === accentPreset) || ACCENT_PRESETS[0];
    const isLight = visualTheme === 'luma-light';
    const isOled = visualTheme === 'ios-dark';
    const isTitanium = visualTheme === 'titanium';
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
    }
    document.documentElement.style.setProperty('--ic-accent', hex);
    document.documentElement.style.setProperty('--ic-accent-rgb', rgb);
    document.documentElement.style.setProperty('--ic-accent-fg', fg);
    document.documentElement.style.setProperty(
      '--ic-accent-soft',
      `rgba(${rgb}, ${isLight ? 0.08 : 0.14})`
    );
    document.documentElement.style.setProperty(
      '--ic-accent-border',
      `rgba(${rgb}, ${isLight ? 0.22 : 0.34})`
    );
  }, [accentPreset, visualTheme]);

  useEffect(() => {
    try {
      const safeTheme: VisualTheme =
        visualTheme === 'luma-light' ||
        visualTheme === 'ios-dark' ||
        visualTheme === 'titanium' ||
        visualTheme === 'graphite'
          ? visualTheme
          : 'graphite';
      localStorage.setItem('ironcore_visual_theme_v1', JSON.stringify(safeTheme));
      document.documentElement.setAttribute('data-theme', safeTheme);
      const bg =
        safeTheme === 'luma-light'
          ? '#f2f2f0'
          : safeTheme === 'ios-dark'
          ? '#000000'
          : safeTheme === 'titanium'
          ? '#0d0f13'
          : '#0f1115';
      document.body.style.backgroundColor = bg;
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', bg);
    } catch {}
  }, [visualTheme]);

  useEffect(() => {
    try {
      localStorage.setItem('ironcore_accent_preset_v2', JSON.stringify(accentPreset));
    } catch {}
  }, [accentPreset]);
}
