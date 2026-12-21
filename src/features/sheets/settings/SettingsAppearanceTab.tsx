import React from 'react';
import { CheckIcon } from '../../../components/Icons';
import { NativeiOSBridge } from '../../../engine/iosBridge';
import type { IOSSettings } from '../../../types';
import {
  ACCENT_PRESETS,
  type AccentPreset,
  type VisualTheme,
} from '../../../utils/appHelpers';

export const THEME_DEFAULT_ACCENT: Record<VisualTheme, AccentPreset> = {
  graphite: 'mono',
  'ios-dark': 'mono',
  'luma-light': 'mono',
  titanium: 'green',
  'rose-quartz': 'rose',
  'lilac-velvet': 'lavender',
};

interface MaterialCardDef {
  id: VisualTheme;
  label: string;
  sub: string;
  dot: string;
  swatchStyle: React.CSSProperties;
  isLight?: boolean;
}

const MATERIAL_CARDS: MaterialCardDef[] = [
  {
    id: 'graphite',
    label: 'Raw Titanium',
    sub: 'Графит · Лайм',
    dot: '#c8f550',
    swatchStyle: {
      background:
        'linear-gradient(145deg, #272b33 0%, #171a20 58%, #101216 100%)',
      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.14)',
    },
  },
  {
    id: 'ios-dark',
    label: 'Stealth OLED',
    sub: 'Чёрный · Оранж',
    dot: '#ff5a1f',
    swatchStyle: {
      background: 'linear-gradient(180deg, #09090b 0%, #000000 100%)',
      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.10)',
    },
  },
  {
    id: 'luma-light',
    label: 'Braun Ceramic',
    sub: 'Матовая керамика',
    dot: '#e54826',
    isLight: true,
    swatchStyle: {
      background:
        'linear-gradient(160deg, #fbfbfa 0%, #ecece8 60%, #e1e1dc 100%)',
      boxShadow:
        'inset 0 1px 0 rgba(255,255,255,0.9), inset 0 -1px 2px rgba(17,18,20,0.06)',
    },
  },
  {
    id: 'titanium',
    label: 'Forged Carbon',
    sub: 'Карбон · Изумруд',
    dot: '#10b981',
    swatchStyle: {
      background:
        'repeating-linear-gradient(125deg, rgba(255,255,255,0.055) 0 2px, transparent 2px 5px), repeating-linear-gradient(35deg, rgba(16,185,129,0.08) 0 1.5px, transparent 1.5px 6px), linear-gradient(145deg, #171c1b 0%, #0b0e0d 100%)',
      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.12)',
    },
  },
  {
    id: 'rose-quartz',
    label: 'Rose Quartz',
    sub: 'Бархат · Роза',
    dot: '#f472b6',
    swatchStyle: {
      background:
        'radial-gradient(circle at 22% 18%, rgba(244,114,182,0.22), transparent 62%), linear-gradient(145deg, #271b2a 0%, #160f19 100%)',
      boxShadow: 'inset 0 1px 0 rgba(244,114,182,0.16)',
    },
  },
  {
    id: 'lilac-velvet',
    label: 'Lilac Silk',
    sub: 'Шёлк · Лаванда',
    dot: '#c084fc',
    swatchStyle: {
      background:
        'linear-gradient(132deg, #2c2440 0%, #1a1529 52%, #13101e 100%)',
      boxShadow: 'inset 0 1px 0 rgba(192,132,252,0.18)',
    },
  },
];

interface SettingsAppearanceTabProps {
  visualTheme: VisualTheme;
  setVisualTheme: React.Dispatch<React.SetStateAction<VisualTheme>>;
  accentPreset: AccentPreset;
  setAccentPreset: React.Dispatch<React.SetStateAction<AccentPreset>>;
  iosSettings: IOSSettings;
  setIosSettings: React.Dispatch<React.SetStateAction<IOSSettings>>;
  subTabAnimClass: string;
}

export const SettingsAppearanceTab: React.FC<SettingsAppearanceTabProps> = ({
  visualTheme,
  setVisualTheme,
  accentPreset,
  setAccentPreset,
  iosSettings,
  setIosSettings,
  subTabAnimClass,
}) => {
  const defaultAccentForTheme = THEME_DEFAULT_ACCENT[visualTheme];
  const isCustomAccent = accentPreset !== defaultAccentForTheme;

  return (
    <div key="appearance" className={`space-y-3 ${subTabAnimClass}`}>
      {/* Live Mini UI Preview */}
      <div className="ic-grouped-section">
        <div className="ic-grouped-row space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: 'var(--ic-accent)' }}
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold luma-title truncate">
                  Жим лёжа · Подход 3 из 4
                </div>
                <div className="text-[10.5px] luma-muted">
                  Живое превью выбранного материала
                </div>
              </div>
            </div>
            <span
              className="px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0"
              style={{
                backgroundColor: 'var(--ic-accent)',
                color: 'var(--ic-accent-fg)',
              }}
            >
              Готово
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full overflow-hidden bg-[var(--ic-track-bg)]">
            <div
              className="ic-bar-gpu h-full w-full rounded-full"
              style={{
                backgroundColor: 'var(--ic-accent)',
                transform: 'scaleX(0.72)',
              }}
            />
          </div>
        </div>
      </div>

      {/* Materials (2x3 real CSS surface swatches) + Signal Accent */}
      <div className="ic-grouped-section">
        <div className="ic-grouped-row space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="font-semibold luma-title">Материалы</div>
            <span className="text-[10.5px] luma-muted">
              {MATERIAL_CARDS.find((m) => m.id === visualTheme)?.label}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {MATERIAL_CARDS.map((th) => {
              const active = visualTheme === th.id;
              return (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setVisualTheme(th.id);
                    setAccentPreset(THEME_DEFAULT_ACCENT[th.id]);
                  }}
                  style={
                    active
                      ? {
                          borderColor: 'var(--ic-accent-border)',
                          backgroundColor: 'var(--ic-accent-soft)',
                        }
                      : undefined
                  }
                  className={`ic-tactile relative p-2 rounded-xl border text-left flex items-center gap-2 transition-colors ${
                    active
                      ? 'luma-title'
                      : 'luma-surface-tile border-transparent opacity-85 hover:opacity-100'
                  }`}
                >
                  <span
                    style={th.swatchStyle}
                    className={`relative w-8 h-8 rounded-lg border shrink-0 flex items-end justify-end p-1 ${
                      th.isLight
                        ? 'border-black/10'
                        : 'border-white/15'
                    }`}
                  >
                    <span
                      style={{ backgroundColor: th.dot }}
                      className="w-2 h-2 rounded-full"
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-semibold luma-title truncate">
                      {th.label}
                    </span>
                    <span className="block text-[10px] leading-tight luma-muted truncate">
                      {th.sub}
                    </span>
                  </span>
                  {active && (
                    <span
                      className="w-4 h-4 rounded-full shrink-0 flex items-center justify-center"
                      style={{
                        backgroundColor: 'var(--ic-accent)',
                        color: 'var(--ic-accent-fg)',
                      }}
                      aria-hidden="true"
                    >
                      <CheckIcon className="w-2.5 h-2.5" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="ic-grouped-row space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium luma-title">Сигнальный акцент</span>
            {isCustomAccent && (
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                  setAccentPreset(defaultAccentForTheme);
                }}
                className="text-[11px] font-medium luma-muted hover:text-[var(--ic-ink)] underline underline-offset-2 transition-colors"
              >
                По умолчанию
              </button>
            )}
          </div>
          <div className="flex items-center justify-between gap-1.5">
            {ACCENT_PRESETS.map((ap) => {
              const selected = accentPreset === ap.id;
              return (
                <button
                  key={ap.id}
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setAccentPreset(ap.id);
                  }}
                  title={ap.label}
                  aria-label={`Акцент ${ap.label}`}
                  style={{ backgroundColor: ap.hex }}
                  className={`w-6 h-6 rounded-full border border-black/15 transition-transform active:scale-90 ${
                    selected
                      ? 'ring-2 ring-[var(--ic-ink)] ring-offset-2 ring-offset-[var(--ic-sheet-bg)] scale-105'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Season & Effects (separate card) */}
      <div className="ic-grouped-section">
        <div className="ic-grouped-row flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10.5px] font-medium uppercase tracking-wider luma-muted mb-0.5">
              Сезон и эффекты
            </div>
            <div className="font-medium luma-title">Зимний режим и снег</div>
            <div className="text-[11px] luma-muted">
              Мягкий снегопад и кнопка снежков
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={iosSettings.winterMode !== false}
            onClick={() => {
              NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
              setIosSettings((s) => ({
                ...s,
                winterMode: s.winterMode === false,
              }));
            }}
            className={`ic-ios-switch shrink-0 ${
              iosSettings.winterMode !== false ? 'is-on' : ''
            }`}
          >
            <div className="ic-ios-switch-thumb" />
          </button>
        </div>
      </div>
    </div>
  );
};
