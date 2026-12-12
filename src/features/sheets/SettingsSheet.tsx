import React, { useRef, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { NativeiOSBridge } from '../../engine/iosBridge';
import { isMotionSensorSupported, requestMotionSensorPermission } from '../../services/motionSensors';
import { computeRealRestTelemetrySec } from '../../storage/eventLog';
import { openLabModal, openOnboardingModal, useAppUI80 } from '../../stores/appExternalStores';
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
  getVaultTotalBytes,
  isOpfsSupported,
  listVaultMedia,
  readVaultMediaObjectUrl,
  VaultMediaItem,
} from '../../storage/opfsVault';
import { enableBackgroundPush } from '../../services/webPush';
import {
  CloudAccountInfo,
  getCloudAccountInfo,
  OAuthProviderId,
  sendCloudEmailLink,
  signInWithOAuthProvider,
  signOutCloudAccount,
} from '../../services/cloudSync';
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
  const [vaultItems, setVaultItems] = useState<VaultMediaItem[]>([]);
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState<string>('');
  const [shakeMsg, setShakeMsg] = useState<string>('');
  const ui80 = useAppUI80();
  const pro = useProStore();
  const [crashCount, setCrashCount] = useState<number>(() => getCrashLogs().length);
  const [authAccount, setAuthAccount] = useState<CloudAccountInfo | null>(null);
  const [authLoading, setAuthLoading] = useState<OAuthProviderId | 'email' | 'signout' | null>(null);
  const [showEmailLogin, setShowEmailLogin] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [authMsg, setAuthMsg] = useState<{ ok: boolean; text: string } | null>(null);

  React.useEffect(() => {
    if (isSettingsSheetOpen && activeTab === 'data') {
      setVaultItems(listVaultMedia());
      setCrashCount(getCrashLogs().length);
      void getCloudAccountInfo().then((info) => setAuthAccount(info));
    }
    if (!isSettingsSheetOpen && previewVideoUrl) {
      URL.revokeObjectURL(previewVideoUrl);
      setPreviewVideoUrl(null);
    }
  }, [isSettingsSheetOpen, activeTab]);
  const [pushStatus, setPushStatus] = useState('');
  const importJsonRef = useRef<HTMLInputElement | null>(null);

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

            {/* Event Log Rest Telemetry */}
            {(() => {
              const tel = computeRealRestTelemetrySec();
              return tel.avgRestSec ? (
                <div className="ic-grouped-section">
                  <div className="ic-grouped-row flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium luma-title">Реальный темп отдыха</div>
                      <div className="text-[11px] luma-muted mt-0.5">
                        По журналу событий ({tel.samples} интерв.)
                      </div>
                    </div>
                    <span className="font-mono tabular text-xs font-semibold ic-signal-text">
                      {Math.floor(tel.avgRestSec / 60)}:{String(tel.avgRestSec % 60).padStart(2, '0')}
                    </span>
                  </div>
                </div>
              ) : null;
            })()}

            {/* IRON CORE 8.1.6: Account & OAuth Sign-In (Apple / Google / Email) */}
            <div className="ic-grouped-section">
              <div className="ic-grouped-row space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          authAccount && !authAccount.isAnonymous
                            ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]'
                            : 'bg-[var(--ic-ink-muted,#8b93a1)] opacity-60'
                        }`}
                      />
                      <span className="font-medium luma-title">
                        {authAccount && !authAccount.isAnonymous
                          ? authAccount.email || 'Аккаунт подключён'
                          : 'Гостевой режим · Офлайн'}
                      </span>
                    </div>
                    <div className="text-[11px] luma-muted mt-0.5">
                      {authAccount && !authAccount.isAnonymous
                        ? 'Облачная синхронизация тренировок активна'
                        : 'Войди через Apple, Google или почту для облачной синхронизации'}
                    </div>
                  </div>
                  {authAccount && !authAccount.isAnonymous && (
                    <button
                      type="button"
                      disabled={authLoading !== null}
                      onClick={async () => {
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                        setAuthLoading('signout');
                        setAuthMsg(null);
                        await signOutCloudAccount();
                        setAuthAccount(null);
                        setAuthLoading(null);
                        setAuthMsg({ ok: true, text: 'Вы вышли из аккаунта. Локальные данные сохранены.' });
                      }}
                      className="luma-surface-tile px-3 py-1.5 rounded-full text-[11px] font-medium active:scale-95 shrink-0 disabled:opacity-50"
                    >
                      {authLoading === 'signout' ? '…' : 'Выйти'}
                    </button>
                  )}
                </div>

                {(!authAccount || authAccount.isAnonymous) && (
                  <div className="space-y-2 pt-0.5">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={authLoading !== null}
                        onClick={async () => {
                          NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                          setAuthMsg(null);
                          setAuthLoading('apple');
                          const res = await signInWithOAuthProvider('apple');
                          if (!res.ok) {
                            setAuthLoading(null);
                            setAuthMsg({ ok: false, text: res.message || 'Ошибка входа через Apple' });
                          }
                        }}
                        className="h-[42px] rounded-[12px] bg-white text-[#0b0c0f] font-semibold text-[13px] flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-60"
                      >
                        <svg className="w-[15px] h-[15px] -mt-[1px]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
                        </svg>
                        <span>{authLoading === 'apple' ? 'Apple…' : 'Apple'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={authLoading !== null}
                        onClick={async () => {
                          NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                          setAuthMsg(null);
                          setAuthLoading('google');
                          const res = await signInWithOAuthProvider('google');
                          if (!res.ok) {
                            setAuthLoading(null);
                            setAuthMsg({ ok: false, text: res.message || 'Ошибка входа через Google' });
                          }
                        }}
                        className="h-[42px] rounded-[12px] luma-surface-tile font-semibold text-[13px] luma-title flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-60 border border-[var(--ic-card-border,rgba(255,255,255,0.1))]"
                      >
                        <svg className="w-[15px] h-[15px]" viewBox="0 0 24 24" aria-hidden="true">
                          <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
                          <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
                          <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
                        </svg>
                        <span>{authLoading === 'google' ? 'Google…' : 'Google'}</span>
                      </button>
                    </div>

                    {!showEmailLogin ? (
                      <button
                        type="button"
                        onClick={() => {
                          NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                          setShowEmailLogin(true);
                        }}
                        className="w-full py-1.5 text-[12px] font-medium luma-muted hover:text-[var(--ic-ink)] transition-colors"
                      >
                        Войти по электронной почте
                      </button>
                    ) : (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!emailInput.trim() || authLoading !== null) return;
                          NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                          setAuthLoading('email');
                          setAuthMsg(null);
                          const res = await sendCloudEmailLink(emailInput);
                          setAuthLoading(null);
                          setAuthMsg({ ok: res.ok, text: res.message });
                        }}
                        className="flex gap-1.5"
                      >
                        <input
                          type="email"
                          required
                          value={emailInput}
                          onChange={(e) => setEmailInput(e.target.value)}
                          placeholder="name@example.com"
                          className="flex-1 h-[38px] px-3 rounded-[10px] text-[13px] luma-title bg-[var(--ic-well-bg,#111318)] border border-[var(--ic-card-border,rgba(255,255,255,0.1))] focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={authLoading !== null}
                          className="ic-mono-btn px-3 h-[38px] rounded-[10px] text-[12px] font-semibold active:scale-95 disabled:opacity-50"
                        >
                          {authLoading === 'email' ? '…' : 'Ок'}
                        </button>
                      </form>
                    )}
                  </div>
                )}

                {authMsg && (
                  <div
                    className={`px-3 py-2 rounded-[10px] text-[11px] leading-snug border ${
                      authMsg.ok
                        ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200'
                        : 'bg-rose-500/10 border-rose-400/30 text-rose-200'
                    }`}
                  >
                    {authMsg.text}
                  </div>
                )}
              </div>
            </div>

            {/* IRON CORE 8.1 PRO Status & Cloud Sync Pill */}
            <div className="ic-grouped-section">
              <div className="ic-grouped-row flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium luma-title">
                    IRON CORE · {formatTierLabel(pro.entitlement.tier, pro.entitlement.betaMode)}
                  </div>
                  <div className="text-[11px] luma-muted mt-0.5">
                    AI-квота: {pro.entitlement.aiUsed}/{pro.entitlement.aiLimit} ·{' '}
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
                  <div className="text-[11px] luma-muted mt-0.5">{ui80.crdtSyncStatus}</div>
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
                  <div className="font-medium luma-title">Калибровка профиля</div>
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

            {/* Private OPFS Local Binary Media Vault */}
            <div className="ic-grouped-section">
              <div className="ic-grouped-row flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium luma-title">Медиа-сейф ({isOpfsSupported() ? 'OPFS' : 'Локально'})</div>
                  <div className="text-[11px] luma-muted mt-0.5">
                    Приватные видео и фото · {vaultItems.length} ({(getVaultTotalBytes() / (1024 * 1024)).toFixed(1)} МБ)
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
                          if (previewVideoUrl) URL.revokeObjectURL(previewVideoUrl);
                          const url = await readVaultMediaObjectUrl(item);
                          if (url) {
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
                  Запиши подход через HUD-камеру и нажми «В сейф» — видео останется только на телефоне.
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
