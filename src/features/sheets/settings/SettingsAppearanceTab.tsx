import React, { useEffect, useState } from 'react';
import { CheckIcon } from '../../../components/Icons';
import { NativeiOSBridge } from '../../../engine/iosBridge';
import type { IOSSettings } from '../../../types';
import { getTransparentBustThumbUrl } from '../../../utils/bustThumbCutout';
import { type OnboardingGender } from '../../../utils/onboardingTour';
import { resolveWinterModeLevel } from '../../../utils/winterFx';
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
  activeGender?: OnboardingGender;
  onOpenCalibration?: () => void;
  onStartFullTour?: () => void;
}

export const SettingsAppearanceTab: React.FC<SettingsAppearanceTabProps> = ({
  visualTheme,
  setVisualTheme,
  accentPreset,
  setAccentPreset,
  iosSettings,
  setIosSettings,
  subTabAnimClass,
  activeGender = 'male',
  onOpenCalibration,
  onStartFullTour,
}) => {
  const [maleThumbUrl, setMaleThumbUrl] = useState<string | null>(null);
  const [femaleThumbUrl, setFemaleThumbUrl] = useState<string | null>(null);
  const [thumbFailed, setThumbFailed] = useState(false);
  const isLightTheme = visualTheme === 'luma-light';

  useEffect(() => {
    let alive = true;
    Promise.all([getTransparentBustThumbUrl('male'), getTransparentBustThumbUrl('female')])
      .then(([mUrl, fUrl]) => {
        if (!alive) return;
        if (!mUrl && !fUrl) {
          setThumbFailed(true);
          return;
        }
        setMaleThumbUrl(mUrl);
        setFemaleThumbUrl(fUrl);
      })
      .catch(() => {
        if (alive) setThumbFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);
  const defaultAccentForTheme = THEME_DEFAULT_ACCENT[visualTheme];
  const isCustomAccent = accentPreset !== defaultAccentForTheme;

  return (
    <div key="appearance" className={`space-y-3 ${subTabAnimClass}`}>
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
        <div className="ic-grouped-row space-y-2.5">
          <div className="min-w-0">
            <div className="text-[10.5px] font-medium uppercase tracking-wider luma-muted mb-0.5">
              Сезон и эффекты
            </div>
            <div className="font-medium luma-title">Зимний режим</div>
            <div className="text-[11px] luma-muted">
              Лёгкий — иней, 3D-свет и сезон без снегопада
            </div>
          </div>
          {(() => {
            const currentLevel = resolveWinterModeLevel(iosSettings);
            const options: Array<{ id: 'off' | 'light' | 'full'; label: string }> = [
              { id: 'off', label: 'Выкл' },
              { id: 'light', label: 'Лёгкий' },
              { id: 'full', label: 'Полный' },
            ];
            return (
              <div
                role="radiogroup"
                aria-label="Уровень зимнего режима"
                className="grid grid-cols-3 gap-1 p-1 rounded-[12px] slate-well border border-[var(--ic-well-border)]"
              >
                {options.map((opt) => {
                  const active = currentLevel === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                        setIosSettings((s) => ({
                          ...s,
                          winterModeLevel: opt.id,
                          winterMode: opt.id !== 'off',
                        }));
                      }}
                      className={`ic-tactile h-8 rounded-[9px] text-[12px] font-medium transition-colors ${
                        active
                          ? 'ic-mono-pill-active luma-title shadow-sm'
                          : 'luma-muted hover:text-[var(--ic-ink)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Athlete Models & Onboarding (native themed card below Winter Mode) */}
      {(onOpenCalibration || onStartFullTour) && (
        <div className="ic-grouped-section">
          <div className="ic-grouped-row flex items-center justify-between gap-3 py-2.5">
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                onOpenCalibration?.();
              }}
              aria-label="Калибровка профиля и 3D-сканер"
              title="Калибровка профиля"
              className="shrink-0 h-14 flex items-end justify-center -space-x-2 bg-transparent hover:opacity-95 active:opacity-85 transition-opacity"
            >
              {thumbFailed || (!maleThumbUrl && !femaleThumbUrl) ? (
                <svg
                  width="56"
                  height="52"
                  viewBox="0 0 56 52"
                  fill="none"
                  className="text-[var(--ic-ink-muted)] opacity-50"
                  aria-hidden="true"
                >
                  <circle cx="20" cy="18" r="8" fill="currentColor" opacity="0.45" />
                  <path d="M6 48c1-10 7-16 14-16s13 6 14 16H6Z" fill="currentColor" opacity="0.45" />
                  <circle cx="36" cy="17" r="7.5" fill="currentColor" />
                  <path d="M23 48c1-9.5 6.5-15.5 13-15.5S48 38.5 49 48H23Z" fill="currentColor" />
                </svg>
              ) : (
                <>
                  {maleThumbUrl && (
                    <img
                      src={maleThumbUrl}
                      alt=""
                      draggable={false}
                      className={`h-14 w-auto object-contain select-none pointer-events-none ${
                        isLightTheme ? 'drop-shadow-[0_2px_4px_rgba(0,0,0,0.16)]' : ''
                      } ${activeGender === 'male' ? 'opacity-100' : 'opacity-35'}`}
                    />
                  )}
                  {femaleThumbUrl && (
                    <img
                      src={femaleThumbUrl}
                      alt=""
                      draggable={false}
                      className={`h-14 w-auto object-contain select-none pointer-events-none ${
                        isLightTheme ? 'drop-shadow-[0_2px_4px_rgba(0,0,0,0.16)]' : ''
                      } ${activeGender === 'female' ? 'opacity-100' : 'opacity-35'}`}
                    />
                  )}
                </>
              )}
            </button>

            <div
              className="grid grid-cols-2 gap-1 p-1 rounded-[12px] slate-well border border-[var(--ic-well-border)] shrink-0"
              role="group"
              aria-label="Калибровка и инструктаж"
            >
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                  onOpenCalibration?.();
                }}
                aria-label="Калибровка профиля"
                title="Калибровка профиля"
                className="ic-tactile h-9 px-3 rounded-[9px] flex items-center justify-center gap-1.5 text-[11.5px] font-medium luma-muted hover:text-[var(--ic-ink)] transition-colors"
              >
                <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M2.5 6V3.5a1 1 0 0 1 1-1H6" />
                  <path d="M12 2.5h2.5a1 1 0 0 1 1 1V6" />
                  <path d="M15.5 12v2.5a1 1 0 0 1-1 1H12" />
                  <path d="M6 15.5H3.5a1 1 0 0 1-1-1V12" />
                  <circle cx="9" cy="9" r="1" fill="currentColor" stroke="none" />
                </svg>
                <span>Скан</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                  onStartFullTour?.();
                }}
                aria-label="Полный инструктаж (9 шагов)"
                title="Инструктаж (9 шагов)"
                className="ic-tactile h-9 px-3 rounded-[9px] flex items-center justify-center gap-1.5 text-[11.5px] font-medium luma-muted hover:text-[var(--ic-ink)] transition-colors"
              >
                <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="4" cy="13.5" r="1.5" />
                  <circle cx="9" cy="4.5" r="1.5" />
                  <circle cx="14" cy="13.5" r="1.5" />
                  <path d="M4.8 12.2 8.2 5.8" />
                  <path d="M9.8 5.8 13.2 12.2" />
                </svg>
                <span>Тур</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
