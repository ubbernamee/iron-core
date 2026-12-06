import React, { useRef, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { NativeiOSBridge } from '../../engine/iosBridge';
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
  handleImportBackup: (file?: File) => Promise<void>;
  applyBackupPayload: (rawIncoming: Partial<FullBackupPayload>, reason: string) => Promise<void>;
}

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
  handleImportBackup,
  applyBackupPayload,
}) => {
  const [pushStatus, setPushStatus] = useState('');
  const importJsonRef = useRef<HTMLInputElement | null>(null);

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
        {/* Section 1: Appearance (InsetGrouped) */}
        <div>
          <div className="ic-grouped-label">Оформление</div>
          <div className="ic-grouped-section">
            <div className="ic-grouped-row space-y-2.5">
              <div>
                <div className="font-semibold luma-title">Поверхность и тема</div>
                <div className="text-[11px] luma-muted mt-0.5">Тёмная и светлая палитра интерфейса</div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'graphite', label: 'Графит' },
                    { id: 'luma-light', label: 'Светлая' },
                    { id: 'ios-dark', label: 'OLED Чёрная' },
                    { id: 'titanium', label: 'Титан' },
                  ] as { id: VisualTheme; label: string }[]
                ).map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                      setVisualTheme(th.id);
                    }}
                    className={`py-2 rounded-xl text-xs font-semibold transition-all active:scale-95 ${
                      visualTheme === th.id
                        ? 'luma-primary-btn'
                        : 'luma-surface-tile'
                    }`}
                  >
                    {th.label}
                  </button>
                ))}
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
                        ? 'ring-2 ring-white ring-offset-2 ring-offset-[#14161b] scale-110'
                        : 'opacity-65 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Section 2: Hardware & Haptics (InsetGrouped) */}
        <div>
          <div className="ic-grouped-label">Отклик и устройство</div>
          <div className="ic-grouped-section">
            <div className="ic-grouped-row flex items-center justify-between gap-3">
              <div>
                <div className="font-medium luma-title">Тактильный отклик (Taptic)</div>
                <div className="text-[11px] luma-muted mt-0.5">Микровибрация при кликах и подходах</div>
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

            <div className="ic-grouped-row flex items-center justify-between gap-3">
              <div>
                <div className="font-medium luma-title">Звук железа и таймера</div>
                <div className="text-[11px] luma-muted mt-0.5">Лёгкий лязг блинов в 3D и сигнал отдыха</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={iosSettings.soundEffectsEnabled}
                onClick={() => {
                  const next = !iosSettings.soundEffectsEnabled;
                  setIosSettings((s) => ({ ...s, soundEffectsEnabled: next }));
                  if (next) NativeiOSBridge.playPlateClank(true, 1.0);
                }}
                className={`ic-ios-switch ${iosSettings.soundEffectsEnabled ? 'is-on' : ''}`}
              >
                <div className="ic-ios-switch-thumb" />
              </button>
            </div>

            <div className="ic-grouped-row flex items-center justify-between gap-3">
              <div>
                <div className="font-medium luma-title">Не гасить экран</div>
                <div className="text-[11px] luma-muted mt-0.5">Держит экран активным между подходами</div>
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
        </div>

        {/* Section 3: Notifications & Dynamic Island (InsetGrouped) */}
        <div>
          <div className="ic-grouped-label">Уведомления и остров</div>
          <div className="ic-grouped-section">
            <div className="ic-grouped-row space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium luma-title">Фоновые Push-уведомления</div>
                  <div className="text-[11px] luma-muted mt-0.5">Сигнал окончания отдыха на экране блокировки</div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await enableBackgroundPush();
                    setPushStatus(res.message);
                  }}
                  className="luma-primary-btn px-3 py-1.5 rounded-xl font-semibold shrink-0 active:scale-95 transition-transform"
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
                  <div className="text-[11px] luma-muted mt-0.5">Запуск родного таймера iPhone через Команды</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={iosSettings.shortcutsIslandEnabled}
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setIosSettings((s) => ({ ...s, shortcutsIslandEnabled: !s.shortcutsIslandEnabled }));
                  }}
                  className={`ic-ios-switch ${iosSettings.shortcutsIslandEnabled ? 'is-on' : ''}`}
                >
                  <div className="ic-ios-switch-thumb" />
                </button>
              </div>

              {iosSettings.shortcutsIslandEnabled && (
                <div className="pt-2.5 border-t border-white/[0.06] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] luma-muted">Имя команды iOS</span>
                    <input
                      type="text"
                      value={iosSettings.shortcutName}
                      onChange={(e) => setIosSettings((s) => ({ ...s, shortcutName: e.target.value }))}
                      className="w-36 luma-surface-tile rounded-lg px-2.5 py-1 font-mono text-xs luma-title focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => NativeiOSBridge.triggerShortcutsDynamicIslandTimer(60, iosSettings.shortcutName)}
                    className="w-full py-2 rounded-xl luma-surface-tile text-xs font-medium active:scale-[0.98] transition-transform"
                  >
                    Проверить таймер 60с в Dynamic Island ↗
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Section 4: Data & Snapshots (InsetGrouped) */}
        <div>
          <div className="ic-grouped-label">Данные и резервные копии</div>
          <div className="ic-grouped-section">
            <div className="ic-grouped-row flex items-center justify-between gap-2">
              <div>
                <div className="font-medium luma-title">Бэкап базы (JSON)</div>
                <div className="text-[11px] luma-muted mt-0.5">Локальный экспорт и восстановление</div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="luma-primary-btn px-3 py-1.5 rounded-xl text-xs font-semibold active:scale-95 transition-transform"
                >
                  Экспорт
                </button>
                <button
                  type="button"
                  onClick={() => importJsonRef.current?.click()}
                  className="luma-surface-tile px-3 py-1.5 rounded-xl text-xs font-medium active:scale-95 transition-transform"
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

            {snapshots.length > 0 && (
              <div className="ic-grouped-row space-y-1.5">
                <div className="text-[11px] luma-muted">Автоснимки ({snapshots.length})</div>
                <div className="space-y-1.5 max-h-28 overflow-y-auto">
                  {snapshots.slice(0, 3).map((snap) => (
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
            )}
          </div>
        </div>
      </div>
    </BottomSheet>
  );
};
