import React, { useRef, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { NativeiOSBridge } from '../../engine/iosBridge';
import { SoundProfileId } from '../../engine/soundEngine';
import { enableBackgroundPush } from '../../services/webPush';
import { SnapshotRecord } from '../../storage/db';
import { FullBackupPayload, IOSSettings } from '../../types';
import {
  ACCENT_PRESETS,
  type AccentPreset,
  type VisualTheme,
} from '../../utils/appHelpers';

export interface SettingsSheetProps {
  isSettingsSheetOpen: boolean;
  setIsSettingsSheetOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSheetDragRatio: React.Dispatch<React.SetStateAction<number>>;
  isNativeApp: boolean;
  visualTheme: VisualTheme;
  setVisualTheme: React.Dispatch<React.SetStateAction<VisualTheme>>;
  accentPreset: AccentPreset;
  setAccentPreset: React.Dispatch<React.SetStateAction<AccentPreset>>;
  iosSettings: IOSSettings;
  setIosSettings: React.Dispatch<React.SetStateAction<IOSSettings>>;
  snapshots: SnapshotRecord[];
  handleExportBackup: () => void;
  handleExportEncryptedBackup?: () => void;
  handleImportBackup: (file?: File) => Promise<void>;
  applyBackupPayload: (rawIncoming: Partial<FullBackupPayload>, reason: string) => Promise<void>;
}

type SettingsTab = 'appearance' | 'device' | 'data';

const SETTINGS_TABS: { id: SettingsTab; label: string }[] = [
  { id: 'appearance', label: 'Вид' },
  { id: 'device', label: 'Устройство' },
  { id: 'data', label: 'Данные' },
];

export const SettingsSheet: React.FC<SettingsSheetProps> = ({
  isSettingsSheetOpen,
  setIsSettingsSheetOpen,
  setSheetDragRatio,
  isNativeApp,
  visualTheme,
  setVisualTheme,
  accentPreset,
  setAccentPreset,
  iosSettings,
  setIosSettings,
  snapshots,
  handleExportBackup,
  handleExportEncryptedBackup,
  handleImportBackup,
  applyBackupPayload,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('appearance');
  const [showSoundTest, setShowSoundTest] = useState(false);
  const [pushStatus, setPushStatus] = useState('');
  const importJsonRef = useRef<HTMLInputElement | null>(null);
  const [soundProfile, setSoundProfileState] = useState<SoundProfileId>(() =>
    NativeiOSBridge.getSoundProfile()
  );

  const activeTabIdx = Math.max(
    0,
    SETTINGS_TABS.findIndex((t) => t.id === activeTab)
  );

  return (
    <BottomSheet
      isOpen={isSettingsSheetOpen}
      onClose={() => setIsSettingsSheetOpen(false)}
      onDragProgress={setSheetDragRatio}
      title="Настройки"
      subtitle={isNativeApp ? 'Capacitor · ActivityKit' : 'iOS PWA · WebGL'}
      hapticsEnabled={iosSettings.hapticsEnabled}
    >
      <div className="space-y-4 mt-2 text-xs">
        {/* Understated Monochrome 3-Tab Segmented Control */}
        <div className="slate-well rounded-full p-1 border border-[var(--ic-card-border)]">
          <div className="relative grid grid-cols-3">
            <div
              style={{
                width: '33.3333%',
                transform: `translate3d(${activeTabIdx * 100}%, 0, 0)`,
              }}
              className="magnetic-pill absolute inset-y-0 left-0 px-0.5 pointer-events-none"
            >
              <div className="w-full h-full rounded-full ic-mono-pill-active" />
            </div>
            {SETTINGS_TABS.map((tab) => {
              const isAct = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    NativeiOSBridge.playTick(iosSettings.soundEffectsEnabled);
                    setActiveTab(tab.id);
                  }}
                  className={`relative z-10 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                    isAct ? 'luma-title' : 'luma-muted hover:opacity-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* ================= TAB 1: APPEARANCE ================= */}
        {activeTab === 'appearance' && (
          <div className="space-y-3.5">
            <div className="ic-grouped-section">
              <div className="ic-grouped-row space-y-3">
                <div className="font-semibold luma-title">Материалы</div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      {
                        id: 'graphite',
                        label: 'Raw Titanium',
                        sub: 'Графит · Лайм',
                        swatch: '#181b21',
                        dot: '#c8f550',
                      },
                      {
                        id: 'ios-dark',
                        label: 'Stealth OLED',
                        sub: 'Чёрный · Оранж',
                        swatch: '#000000',
                        dot: '#ff5a1f',
                      },
                      {
                        id: 'luma-light',
                        label: 'Braun Ceramic',
                        sub: 'Матовая керамика',
                        swatch: '#f2f2f0',
                        dot: '#e54826',
                      },
                      {
                        id: 'titanium',
                        label: 'Brushed Alloy',
                        sub: 'Холодный металл',
                        swatch: '#1e222b',
                        dot: '#cbd5e1',
                      },
                    ] as {
                      id: VisualTheme;
                      label: string;
                      sub: string;
                      swatch: string;
                      dot: string;
                    }[]
                  ).map((th) => {
                    const active = visualTheme === th.id;
                    return (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() => {
                          NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                          NativeiOSBridge.playTick(iosSettings.soundEffectsEnabled);
                          setVisualTheme(th.id);
                        }}
                        className={`p-2.5 rounded-xl text-left transition-all active:scale-95 flex items-center gap-2.5 ${
                          active
                            ? 'ic-mono-pill-active luma-title'
                            : 'luma-surface-tile opacity-80 hover:opacity-100'
                        }`}
                      >
                        <span
                          style={{ backgroundColor: th.swatch }}
                          className="w-7 h-7 rounded-lg border border-[var(--ic-card-border)] shrink-0 flex items-center justify-center shadow-inner"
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
                          <span className="block text-[10px] luma-muted truncate">{th.sub}</span>
                        </span>
                        {active && (
                          <span
                            style={{ backgroundColor: th.dot }}
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="ic-grouped-row flex items-center justify-between gap-2">
                <span className="font-medium luma-title">Сигнальный акцент</span>
                <div className="flex items-center gap-2">
                  {ACCENT_PRESETS.map((ap) => (
                    <button
                      key={ap.id}
                      type="button"
                      onClick={() => {
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                        NativeiOSBridge.playTick(iosSettings.soundEffectsEnabled);
                        setAccentPreset(ap.id);
                      }}
                      title={ap.label}
                      style={{ backgroundColor: ap.hex }}
                      className={`w-5 h-5 rounded-full transition-transform active:scale-90 ${
                        accentPreset === ap.id
                          ? 'ring-2 ring-current ring-offset-2 ring-offset-[var(--ic-sheet-bg)] scale-110'
                          : 'opacity-65 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 2: DEVICE, SOUND & iOS ================= */}
        {activeTab === 'device' && (
          <div className="space-y-3.5">
            {/* Sound & Haptics */}
            <div className="ic-grouped-section">
              <div className="ic-grouped-row flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium luma-title">Тактильный отклик (Taptic)</div>
                  <div className="text-[11px] luma-muted mt-0.5">
                    Вибрация на кликах и подходах
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={iosSettings.hapticsEnabled}
                  onClick={() => {
                    const next = !iosSettings.hapticsEnabled;
                    setIosSettings((s) => ({ ...s, hapticsEnabled: next }));
                    NativeiOSBridge.haptic('medium', next);
                  }}
                  className={`ic-ios-switch ${iosSettings.hapticsEnabled ? 'is-on' : ''}`}
                >
                  <div className="ic-ios-switch-thumb" />
                </button>
              </div>

              <div className="ic-grouped-row space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium luma-title">Студийная акустика</div>
                    <div className="text-[11px] luma-muted mt-0.5">
                      Клики, штанга и таймер
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={iosSettings.soundEffectsEnabled}
                    onClick={() => {
                      const next = !iosSettings.soundEffectsEnabled;
                      setIosSettings((s) => ({ ...s, soundEffectsEnabled: next }));
                      if (next) NativeiOSBridge.playSetSnap(true);
                    }}
                    className={`ic-ios-switch ${iosSettings.soundEffectsEnabled ? 'is-on' : ''}`}
                  >
                    <div className="ic-ios-switch-thumb" />
                  </button>
                </div>

                {iosSettings.soundEffectsEnabled && (
                  <div className="space-y-2 pt-0.5">
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'titanium', label: 'Titanium' },
                          { id: 'raw-iron', label: 'Raw Iron' },
                          { id: 'braun', label: 'Braun' },
                        ] as { id: SoundProfileId; label: string }[]
                      ).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            NativeiOSBridge.setSoundProfile(p.id);
                            setSoundProfileState(p.id);
                            NativeiOSBridge.playPlateClank(
                              true,
                              p.id === 'raw-iron' ? 0.86 : 1.0
                            );
                          }}
                          className={`py-1.5 rounded-xl text-[11px] font-semibold transition-all active:scale-95 ${
                            soundProfile === p.id
                              ? 'ic-mono-pill-active luma-title'
                              : 'luma-surface-tile luma-muted'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                        setShowSoundTest((v) => !v);
                      }}
                      className="text-[11px] font-medium luma-muted hover:opacity-100 transition-opacity"
                    >
                      {showSoundTest ? 'Скрыть прослушку ▴' : 'Прослушать звуки ▾'}
                    </button>

                    {showSoundTest && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                        {(
                          [
                            { label: 'Клик', fn: () => NativeiOSBridge.playTick(true) },
                            {
                              label: 'Железо',
                              fn: () => NativeiOSBridge.playPlateClank(true, 0.95),
                            },
                            { label: 'Замок', fn: () => NativeiOSBridge.playCollarLatch(true) },
                            { label: 'Подход', fn: () => NativeiOSBridge.playSetSnap(true) },
                            { label: 'Таймер', fn: () => NativeiOSBridge.playChime(true) },
                            { label: 'Новый PR', fn: () => NativeiOSBridge.playPrPulse(true) },
                          ] as const
                        ).map((s) => (
                          <button
                            key={s.label}
                            type="button"
                            onClick={s.fn}
                            className="px-2.5 py-1 rounded-full ic-mono-btn text-[10.5px] font-medium active:scale-95 transition-transform"
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="ic-grouped-row flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium luma-title">Не гасить экран</div>
                  <div className="text-[11px] luma-muted mt-0.5">
                    Не выключать дисплей в зале
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={iosSettings.wakeLockEnabled}
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setIosSettings((s) => ({ ...s, wakeLockEnabled: !s.wakeLockEnabled }));
                  }}
                  className={`ic-ios-switch ${iosSettings.wakeLockEnabled ? 'is-on' : ''}`}
                >
                  <div className="ic-ios-switch-thumb" />
                </button>
              </div>
            </div>

            {/* Notifications & Dynamic Island */}
            <div className="ic-grouped-section">
              <div className="ic-grouped-row space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium luma-title">Фоновые Push-уведомления</div>
                    <div className="text-[11px] luma-muted mt-0.5">
                      Сигнал отдыха в фоне
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await enableBackgroundPush();
                      setPushStatus(res.message);
                    }}
                    className="ic-mono-btn px-3 py-1.5 rounded-full text-[11px] font-semibold shrink-0 active:scale-95 transition-transform"
                  >
                    Включить
                  </button>
                </div>
                {pushStatus && <div className="text-[11px] luma-muted">{pushStatus}</div>}
              </div>

              <div className="ic-grouped-row space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium luma-title">Системный Dynamic Island</div>
                    <div className="text-[11px] luma-muted mt-0.5">
                      Через Команды iOS
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={iosSettings.shortcutsIslandEnabled}
                    onClick={() => {
                      NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                      setIosSettings((s) => ({
                        ...s,
                        shortcutsIslandEnabled: !s.shortcutsIslandEnabled,
                      }));
                    }}
                    className={`ic-ios-switch ${iosSettings.shortcutsIslandEnabled ? 'is-on' : ''}`}
                  >
                    <div className="ic-ios-switch-thumb" />
                  </button>
                </div>

                {iosSettings.shortcutsIslandEnabled && (
                  <div className="pt-2.5 border-t border-[var(--ic-card-border)] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] luma-muted">Имя команды iOS</span>
                      <input
                        type="text"
                        value={iosSettings.shortcutName}
                        onChange={(e) =>
                          setIosSettings((s) => ({ ...s, shortcutName: e.target.value }))
                        }
                        className="w-36 luma-surface-tile rounded-lg px-2.5 py-1 font-mono text-xs luma-title focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        NativeiOSBridge.triggerShortcutsDynamicIslandTimer(
                          60,
                          iosSettings.shortcutName
                        )
                      }
                      className="w-full py-2 rounded-xl ic-mono-btn text-xs font-medium active:scale-[0.98] transition-transform"
                    >
                      Проверить таймер 60с в Dynamic Island ↗
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 3: DATA & BACKUPS ================= */}
        {activeTab === 'data' && (
          <div className="space-y-3.5">
            <div className="ic-grouped-section">
              <div className="ic-grouped-row flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium luma-title">Бэкап базы (JSON)</div>
                  <div className="text-[11px] luma-muted mt-0.5">
                    Экспорт и восстановление
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {handleExportEncryptedBackup && (
                    <button
                      type="button"
                      onClick={handleExportEncryptedBackup}
                      title="Зашифрованный экспорт AES-256-GCM с паролем"
                      className="ic-mono-btn px-2.5 py-1.5 rounded-full text-[11px] font-semibold active:scale-95 transition-transform"
                    >
                      AES-256
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="luma-surface-tile px-2.5 py-1.5 rounded-full text-[11px] font-medium active:scale-95 transition-transform"
                  >
                    JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => importJsonRef.current?.click()}
                    className="luma-surface-tile px-3 py-1.5 rounded-full text-[11px] font-medium active:scale-95 transition-transform"
                  >
                    Импорт
                  </button>
                  <input
                    ref={importJsonRef}
                    type="file"
                    accept="application/json"
                    className="hidden"
                    onChange={(e) => void handleImportBackup(e.target.files?.[0])}
                  />
                </div>
              </div>

              {snapshots.length > 0 ? (
                <div className="ic-grouped-row space-y-1.5">
                  <div className="text-[11px] luma-muted">Автоснимки ({snapshots.length})</div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {snapshots.slice(0, 5).map((snap) => (
                      <div
                        key={snap.id}
                        className="flex items-center justify-between py-1 text-[11px]"
                      >
                        <span className="luma-title truncate pr-2">{snap.reason}</span>
                        <button
                          type="button"
                          onClick={() => void applyBackupPayload(snap.payload, 'Откат к снимку')}
                          className="luma-muted hover:opacity-100 underline shrink-0"
                        >
                          Откатить
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="ic-grouped-row text-[11px] luma-muted">
                  Автоснимки появятся автоматически при изменении программ и весов.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
