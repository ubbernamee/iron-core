import React, { useMemo, useRef, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { NativeiOSBridge } from '../../engine/iosBridge';
import { isMotionSensorSupported, requestMotionSensorPermission } from '../../services/motionSensors';
import { computeRealRestTelemetrySec } from '../../storage/eventLog';
import { openLabModal, openOnboardingModal } from '../../stores/appExternalStores';
import {
  formatCloudSyncLabel,
  formatTierLabel,
  openLegalDocs,
  openProPaywall,
  useProStore,
} from '../../stores/proStore';
import { buildCrashReportText, clearCrashLogs, getCrashLogs } from '../../utils/crashLogger';
import {
  deleteVaultMedia,
  listVaultMedia,
  readVaultMediaObjectUrl,
  VaultMediaItem,
} from '../../storage/opfsVault';
import { enableBackgroundPush } from '../../services/webPush';
import { SnapshotRecord } from '../../storage/db';
import { CoopNudgePosition, FullBackupPayload, IOSSettings } from '../../types';
import { coopStore } from '../../stores/coopStore';
import {
  ACCENT_PRESETS,
  type AccentPreset,
  type VisualTheme,
} from '../../utils/appHelpers';

export interface SettingsSheetProps {
  isSettingsSheetOpen: boolean;
  setIsSettingsSheetOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSheetDragRatio?: (ratio: number) => void;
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
  onOpenCycleReport?: () => void;
  onExportCycleCsv?: () => void;
  handleImportBackup: (file?: File) => Promise<void>;
  applyBackupPayload: (rawIncoming: Partial<FullBackupPayload>, reason: string) => Promise<void>;
}

type SettingsTab = 'appearance' | 'device' | 'data';

const SETTINGS_TABS: { id: SettingsTab; label: string }[] = [
  { id: 'appearance', label: 'Вид' },
  { id: 'device', label: 'Устройство' },
  { id: 'data', label: 'Данные' },
];

const SETTINGS_TAB_ORDER: Record<SettingsTab, number> = {
  appearance: 0,
  device: 1,
  data: 2,
};

const COOP_NUDGE_POSITIONS: { id: CoopNudgePosition; label: string }[] = [
  { id: 'island', label: 'Остров' },
  { id: 'dock', label: 'Над доком' },
  { id: 'center', label: 'Центр' },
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
  onOpenCycleReport,
  onExportCycleCsv,
  handleImportBackup,
  applyBackupPayload,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('appearance');
  const [subDir, setSubDir] = useState<'none' | 'left' | 'right'>('none');
  const [vaultItems, setVaultItems] = useState<VaultMediaItem[]>([]);
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState<string>('');
  const [shakeMsg, setShakeMsg] = useState<string>('');
  const pro = useProStore();
  const [crashCount, setCrashCount] = useState<number>(() => getCrashLogs().length);
  const [restTelemetry, setRestTelemetry] = useState<{ avgRestSec: number | null; samples: number }>({
    avgRestSec: null,
    samples: 0,
  });
  const [showAdvancedData, setShowAdvancedData] = useState<boolean>(false);
  const [pushStatus, setPushStatus] = useState('');
  const [prevIsOpen, setPrevIsOpen] = useState<boolean>(isSettingsSheetOpen);
  if (isSettingsSheetOpen !== prevIsOpen) {
    setPrevIsOpen(isSettingsSheetOpen);
    if (isSettingsSheetOpen) {
      setSubDir('none');
      setShakeMsg('');
      setPushStatus('');
    }
  }

  const isOpenRef = useRef<boolean>(isSettingsSheetOpen);
  isOpenRef.current = isSettingsSheetOpen;
  const previewVideoUrlRef = useRef<string | null>(previewVideoUrl);
  previewVideoUrlRef.current = previewVideoUrl;

  const vaultTotalBytes = useMemo(
    () => vaultItems.reduce((sum, item) => sum + (item.sizeBytes || 0), 0),
    [vaultItems]
  );

  React.useEffect(() => {
    if (isSettingsSheetOpen && activeTab === 'data') {
      setVaultItems(listVaultMedia());
      setCrashCount(getCrashLogs().length);
      setRestTelemetry(computeRealRestTelemetrySec());
    }
    if (!isSettingsSheetOpen && previewVideoUrlRef.current) {
      URL.revokeObjectURL(previewVideoUrlRef.current);
      previewVideoUrlRef.current = null;
      setPreviewVideoUrl(null);
    }
  }, [isSettingsSheetOpen, activeTab]);

  React.useEffect(() => {
    return () => {
      if (previewVideoUrlRef.current) {
        URL.revokeObjectURL(previewVideoUrlRef.current);
        previewVideoUrlRef.current = null;
      }
    };
  }, []);

  const importJsonRef = useRef<HTMLInputElement | null>(null);

  const activeTabIdx = Math.max(
    0,
    SETTINGS_TABS.findIndex((t) => t.id === activeTab)
  );
  const subTabAnimClass =
    subDir === 'right' ? 'ic-subtab-from-right' : subDir === 'left' ? 'ic-subtab-from-left' : '';
  const activeNudgePosIdx = Math.max(
    0,
    COOP_NUDGE_POSITIONS.findIndex((o) => o.id === (iosSettings.coopNudgePosition || 'dock'))
  );

  return (
    <BottomSheet
      isOpen={isSettingsSheetOpen}
      onClose={() => setIsSettingsSheetOpen(false)}
      onDragProgress={setSheetDragRatio}
      title="Настройки"
      subtitle="Оформление, устройство и данные"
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
                    if (tab.id === activeTab) return;
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setSubDir(
                      SETTINGS_TAB_ORDER[tab.id] > SETTINGS_TAB_ORDER[activeTab] ? 'right' : 'left'
                    );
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
          <div key="appearance" className={`space-y-3.5 ${subTabAnimClass}`}>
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
                        label: 'Forged Carbon',
                        sub: 'Карбон · Изумруд',
                        swatch: '#111514',
                        dot: '#10b981',
                      },
                      {
                        id: 'rose-quartz',
                        label: 'Rose Quartz',
                        sub: 'Бархат · Роза',
                        swatch: '#1d1620',
                        dot: '#f472b6',
                      },
                      {
                        id: 'lilac-velvet',
                        label: 'Lilac Silk',
                        sub: 'Шёлк · Лаванда',
                        swatch: '#191625',
                        dot: '#c084fc',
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
                          setVisualTheme(th.id);
                          if (th.id === 'titanium') setAccentPreset('green');
                          if (th.id === 'rose-quartz') setAccentPreset('rose');
                          if (th.id === 'lilac-velvet') setAccentPreset('lavender');
                        }}
                        className={`ic-tactile p-2.5 rounded-xl text-left flex items-center gap-2.5 ${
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
                          <span className="block text-[10px] leading-tight luma-muted">{th.sub}</span>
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

              <div className="ic-grouped-row flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-medium luma-title">Зимний режим и снег</div>
                  <div className="text-[11px] luma-muted">Снегопад на всех вкладках и кнопка снежков</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={iosSettings.winterMode !== false}
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setIosSettings((s) => ({ ...s, winterMode: s.winterMode === false }));
                  }}
                  className={`ic-ios-switch shrink-0 ${iosSettings.winterMode !== false ? 'is-on' : ''}`}
                >
                  <div className="ic-ios-switch-thumb" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 2: DEVICE, SOUND & iOS ================= */}
        {activeTab === 'device' && (
          <div key="device" className={`space-y-3.5 ${subTabAnimClass}`}>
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

              <div className="ic-grouped-row space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium luma-title">Сигнал таймера отдыха</div>
                    <div className="text-[11px] luma-muted mt-0.5">
                      Тихий сигнал в конце отдыха · Интерфейс беззвучный
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={iosSettings.soundEffectsEnabled}
                    onClick={() => {
                      const next = !iosSettings.soundEffectsEnabled;
                      NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                      setIosSettings((s) => ({ ...s, soundEffectsEnabled: next }));
                    }}
                    className={`ic-ios-switch ${iosSettings.soundEffectsEnabled ? 'is-on' : ''}`}
                  >
                    <div className="ic-ios-switch-thumb" />
                  </button>
                </div>

                {iosSettings.soundEffectsEnabled && (
                  <button
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                      NativeiOSBridge.playChime(true);
                    }}
                    className="px-2.5 py-1 rounded-full ic-mono-btn text-[10.5px] font-medium active:scale-95 transition-transform"
                  >
                    Проверить сигнал
                  </button>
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

              <div className="ic-grouped-row space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium luma-title">Встряхивание · Таймер</div>
                    <div className="text-[11px] luma-muted mt-0.5">
                      Встряхни iPhone для старта/сброса отдыха
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(iosSettings.shakeTimerEnabled)}
                    onClick={async () => {
                      const next = !iosSettings.shakeTimerEnabled;
                      if (next) {
                        if (!isMotionSensorSupported()) {
                          setShakeMsg('Акселерометр не поддерживается этим браузером');
                          return;
                        }
                        const ok = await requestMotionSensorPermission();
                        if (!ok) {
                          setShakeMsg('Нет доступа к датчикам движения iOS');
                          return;
                        }
                        setShakeMsg('');
                      }
                      NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                      setIosSettings((s) => ({ ...s, shakeTimerEnabled: next }));
                    }}
                    className={`ic-ios-switch ${iosSettings.shakeTimerEnabled ? 'is-on' : ''}`}
                  >
                    <div className="ic-ios-switch-thumb" />
                  </button>
                </div>
                {shakeMsg && <div className="text-[11px] luma-muted">{shakeMsg}</div>}
              </div>
            </div>

            {/* Notifications & Dynamic Island */}
            <div className="ic-grouped-section">
              <div className="ic-grouped-row space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium luma-title">Показ пингов Co-op</div>
                    <div className="text-[11px] luma-muted mt-0.5">Куда выводить фразы напарника</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                      const now = Date.now();
                      const pos = iosSettings.coopNudgePosition || 'dock';
                      coopStore.setLastNudge({ from: 'Напарник', label: 'Страхую!', at: now });
                      window.setTimeout(() => {
                        if (coopStore.getSnapshot().lastNudge?.at === now) {
                          coopStore.setLastNudge(null);
                        }
                      }, pos === 'center' ? 2500 : pos === 'island' ? 3500 : 4500);
                    }}
                    className="px-2.5 py-1 rounded-lg luma-surface-tile text-[11px] font-semibold text-emerald-300 active:scale-95 transition-transform"
                  >
                    Тест
                  </button>
                </div>
                <div className="relative grid grid-cols-3 p-1 rounded-xl slate-well">
                  <div
                    aria-hidden="true"
                    style={{
                      width: 'calc((100% - 8px) / 3)',
                      transform: `translate3d(${activeNudgePosIdx * 100}%, 0, 0)`,
                    }}
                    className="ic-segmented-thumb pointer-events-none absolute top-1 bottom-1 left-1 rounded-lg ic-mono-pill-active"
                  />
                  {COOP_NUDGE_POSITIONS.map((opt) => {
                    const active = (iosSettings.coopNudgePosition || 'dock') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                          setIosSettings((s) => ({ ...s, coopNudgePosition: opt.id }));
                        }}
                        className={`ic-press-sm relative z-10 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                          active ? 'luma-title' : 'luma-muted'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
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
          <div key="data" className={`space-y-3.5 ${subTabAnimClass}`}>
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

            {/* Event Log Rest Telemetry */}
            {restTelemetry.avgRestSec ? (
              <div className="ic-grouped-section">
                <div className="ic-grouped-row flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium luma-title">Реальный темп отдыха</div>
                    <div className="text-[11px] luma-muted mt-0.5">
                      По журналу событий ({restTelemetry.samples} интерв.)
                    </div>
                  </div>
                  <span className="font-mono tabular text-xs font-semibold ic-signal-text">
                    {Math.floor(restTelemetry.avgRestSec / 60)}:{String(restTelemetry.avgRestSec % 60).padStart(2, '0')}
                  </span>
                </div>
              </div>
            ) : null}

            {/* IRON CORE 8.1 PRO Status & Cloud Sync Pill */}
            <div className="ic-grouped-section">
              <div className="ic-grouped-row flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium luma-title">
                    IRON CORE · {formatTierLabel(pro.entitlement.tier, pro.entitlement.betaMode)}
                  </div>
                  <div className="text-[11px] luma-muted mt-0.5">
                    Сканер по фото: {pro.entitlement.aiUsed}/{pro.entitlement.aiLimit} ·{' '}
                    {formatCloudSyncLabel(pro.cloudSyncState, pro.lastCloudSyncAt)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsSettingsSheetOpen(false);
                    openProPaywall('IRON CORE PRO');
                  }}
                  className="ic-mono-btn px-3 py-1.5 rounded-full text-[11px] font-semibold active:scale-95 shrink-0"
                >
                  {pro.entitlement.betaMode ? 'BETA' : pro.entitlement.isPro ? 'Управление' : 'PRO'}
                </button>
              </div>
            </div>

            {/* IRON CORE 8.0 Quick Tools: Lab, Report, CSV, Calibration, CRDT */}
            <div className="ic-grouped-section">
              <div className="ic-grouped-row flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium luma-title">Отчёт цикла & CSV</div>
                  <div className="text-[11px] luma-muted mt-0.5">Экспорт истории тренировок</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {onOpenCycleReport && (
                    <button
                      type="button"
                      onClick={onOpenCycleReport}
                      className="ic-mono-btn px-2.5 py-1.5 rounded-full text-[11px] font-semibold active:scale-95"
                    >
                      PDF
                    </button>
                  )}
                  {onExportCycleCsv && (
                    <button
                      type="button"
                      onClick={onExportCycleCsv}
                      className="luma-surface-tile px-2.5 py-1.5 rounded-full text-[11px] font-medium active:scale-95"
                    >
                      CSV
                    </button>
                  )}
                </div>
              </div>
              <div className="ic-grouped-row flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium luma-title">Начальная настройка</div>
                  <div className="text-[11px] luma-muted mt-0.5">Онбординг весов, 1ПМ и КБЖУ</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsSettingsSheetOpen(false);
                    openOnboardingModal();
                  }}
                  className="luma-surface-tile px-3 py-1.5 rounded-full text-[11px] font-medium active:scale-95 shrink-0"
                >
                  Запустить
                </button>
              </div>
            </div>

            {/* Collapsible Advanced Tools (keeps Settings airy and clean) */}
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                setShowAdvancedData((v) => !v);
              }}
              className="w-full py-2.5 px-3.5 rounded-2xl luma-surface-tile flex items-center justify-between text-xs font-medium luma-muted hover:text-[var(--ic-ink)] transition-colors"
            >
              <span>Дополнительно (видео и диагностика)</span>
              <span className="font-mono text-[11px]">{showAdvancedData ? 'Скрыть ↑' : 'Открыть ↓'}</span>
            </button>

            {showAdvancedData && (
              <div className="space-y-3">
            {/* Private OPFS Local Binary Media Vault */}
            <div className="ic-grouped-section">
              <div className="ic-grouped-row flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium luma-title">Сохранённые видео</div>
                  <div className="text-[11px] luma-muted mt-0.5">
                    Приватные видео и фото · {vaultItems.length} ({(vaultTotalBytes / (1024 * 1024)).toFixed(1)} МБ)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsSettingsSheetOpen(false);
                    openLabModal('video');
                  }}
                  className="ic-mono-btn px-3 py-1.5 rounded-full text-[11px] font-semibold active:scale-95 shrink-0"
                >
                  Лаборатория
                </button>
              </div>

              {previewVideoUrl && (
                <div className="ic-grouped-row space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium luma-title truncate">{previewTitle}</span>
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(previewVideoUrl);
                        setPreviewVideoUrl(null);
                      }}
                      className="text-[11px] luma-muted underline shrink-0"
                    >
                      Закрыть
                    </button>
                  </div>
                  <video
                    src={previewVideoUrl}
                    controls
                    playsInline
                    className="w-full max-h-56 rounded-xl bg-black"
                  />
                </div>
              )}

              {vaultItems.length > 0 ? (
                <div className="ic-grouped-row space-y-1.5 max-h-44 overflow-y-auto">
                  {vaultItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 py-1 text-[11px]"
                    >
                      <button
                        type="button"
                        onClick={async () => {
                          if (previewVideoUrlRef.current) {
                            URL.revokeObjectURL(previewVideoUrlRef.current);
                            previewVideoUrlRef.current = null;
                          }
                          const url = await readVaultMediaObjectUrl(item);
                          if (url) {
                            if (!isOpenRef.current) {
                              URL.revokeObjectURL(url);
                              return;
                            }
                            setPreviewTitle(item.title);
                            setPreviewVideoUrl(url);
                          }
                        }}
                        className="text-left min-w-0 flex-1 hover:opacity-80"
                      >
                        <div className="luma-title font-medium truncate">{item.title}</div>
                        <div className="font-mono text-[10px] luma-muted">
                          {(item.sizeBytes / (1024 * 1024)).toFixed(1)} МБ · {item.createdAt.slice(0, 10)}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                          const updated = await deleteVaultMedia(item);
                          setVaultItems(updated);
                        }}
                        className="luma-muted hover:text-rose-400 underline shrink-0"
                      >
                        Удалить
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="ic-grouped-row text-[11px] luma-muted">
                  Запиши подход на камеру и нажми «Сохранить» — видео останется только на телефоне.
                </div>
              )}
            </div>

            {/* Crash Diagnostics & Legal Minimum */}
            <div className="ic-grouped-section">
              <div className="ic-grouped-row flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium luma-title">Диагностика ошибок</div>
                  <div className="text-[11px] luma-muted mt-0.5">
                    Записей в журнале: {crashCount}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      void NativeiOSBridge.shareText('IRON CORE Crash Log', buildCrashReportText());
                    }}
                    className="luma-surface-tile px-2.5 py-1.5 rounded-full text-[11px] font-medium active:scale-95"
                  >
                    Отчёт
                  </button>
                  {crashCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        clearCrashLogs();
                        setCrashCount(0);
                      }}
                      className="luma-muted underline text-[11px]"
                    >
                      Очистить
                    </button>
                  )}
                </div>
              </div>
            </div>
              </div>
            )}

            <div className="ic-grouped-section">
              <div className="ic-grouped-row flex items-center justify-between gap-2">
                <span className="font-medium luma-title">Правовая информация</span>
                <div className="flex items-center gap-2 text-[11px] luma-muted">
                  <button
                    type="button"
                    onClick={() => openLegalDocs('privacy')}
                    className="underline hover:opacity-100"
                  >
                    Приватность
                  </button>
                  <button
                    type="button"
                    onClick={() => openLegalDocs('terms')}
                    className="underline hover:opacity-100"
                  >
                    Оферта
                  </button>
                  <button
                    type="button"
                    onClick={() => openLegalDocs('subscription')}
                    className="underline hover:opacity-100"
                  >
                    Отмена
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
