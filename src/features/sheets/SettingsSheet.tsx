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
        subtitle={isNativeApp ? 'Режим: Native Capacitor + ActivityKit' : 'Режим: iOS PWA + Three.js WebGL'}
        hapticsEnabled={iosSettings.hapticsEnabled}
      >
        <div className="space-y-3 mt-2 text-xs">
          {/* Theme & OLED Mode */}
          <div className="p-3.5 rounded-2xl slate-well space-y-2.5">
            <div>
              <div className="font-semibold text-slate-50">Тема оформления</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Тёмная графитовая или чистая светлая тема в стиле Luma</div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'graphite', label: 'Тёмная (Luma)' },
                  { id: 'luma-light', label: 'Светлая (Luma)' },
                  { id: 'ios-dark', label: 'OLED Чёрная' },
                  { id: 'titanium', label: 'Титан' },
                ] as { id: VisualTheme; label: string }[]
              ).map((th) => (
                <button
                  key={th.id}
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setVisualTheme(th.id);
                  }}
                  className={`py-2 rounded-xl font-mono text-[11px] font-bold transition-all active:scale-95 ${
                    visualTheme === th.id
                      ? 'bg-sky-400 text-slate-950'
                      : 'bg-slate-900 text-slate-300 hover:text-white'
                  }`}
                >
                  {th.label}
                </button>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-400/10 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-400">Акцент:</span>
              <div className="flex items-center gap-1.5">
                {ACCENT_PRESETS.map((ap) => (
                  <button
                    key={ap.id}
                    onClick={() => {
                      NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                      setAccentPreset(ap.id);
                    }}
                    title={ap.label}
                    style={{ backgroundColor: ap.hex }}
                    className={`w-6 h-6 rounded-full transition-transform active:scale-90 ${
                      accentPreset === ap.id ? 'ring-2 ring-white ring-offset-2 ring-offset-[#161619] scale-110' : 'opacity-70'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl slate-well flex items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-slate-50">Тактильный отклик (Taptic Engine)</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Микровибрация iOS 18+ при кликах и подходах</div>
            </div>
            <button
              onClick={() => {
                const next = !iosSettings.hapticsEnabled;
                setIosSettings((s) => ({ ...s, hapticsEnabled: next }));
                NativeiOSBridge.haptic('medium', next);
              }}
              className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
                iosSettings.hapticsEnabled ? 'bg-sky-400' : 'bg-slate-800'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-white transition-transform ${
                  iosSettings.hapticsEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="p-3.5 rounded-2xl slate-well flex items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-slate-50">Звук железа и таймера (Web Audio)</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Лёгкий лязг блинов в 3D-сцене и сигнал отдыха</div>
            </div>
            <button
              onClick={() => {
                const next = !iosSettings.soundEffectsEnabled;
                setIosSettings((s) => ({ ...s, soundEffectsEnabled: next }));
                if (next) NativeiOSBridge.playPlateClank(true, 1.0);
              }}
              className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
                iosSettings.soundEffectsEnabled ? 'bg-sky-400' : 'bg-slate-800'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-white transition-transform ${
                  iosSettings.soundEffectsEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="p-3.5 rounded-2xl slate-well flex items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-slate-50">Не гасить экран (Wake Lock)</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Держит экран активным между подходами и на кухне</div>
            </div>
            <button
              onClick={() => {
                NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                setIosSettings((s) => ({ ...s, wakeLockEnabled: !s.wakeLockEnabled }));
              }}
              className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
                iosSettings.wakeLockEnabled ? 'bg-sky-400' : 'bg-slate-800'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-white transition-transform ${
                  iosSettings.wakeLockEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="p-3.5 rounded-2xl slate-well space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-slate-50">Фоновые Push-уведомления (Web Push)</div>
                <div className="text-[11px] text-slate-400 mt-0.5">Сигнал об окончании отдыха на экране блокировки</div>
              </div>
              <button
                onClick={async () => {
                  const res = await enableBackgroundPush();
                  setPushStatus(res.message);
                }}
                className="px-3 py-1.5 rounded-xl bg-sky-400 text-slate-950 font-bold shrink-0 active:scale-90"
              >
                Включить
              </button>
            </div>
            {pushStatus && <div className="font-mono text-[10px] text-sky-300">{pushStatus}</div>}
          </div>

          <div className="p-3.5 rounded-2xl slate-well space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-slate-50">Системный Dynamic Island (Команды)</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Запускает родной таймер iPhone прямо в вырезе и на экране блокировки
                </div>
              </div>
              <button
                onClick={() => {
                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                  setIosSettings((s) => ({ ...s, shortcutsIslandEnabled: !s.shortcutsIslandEnabled }));
                }}
                className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
                  iosSettings.shortcutsIslandEnabled ? 'bg-sky-400' : 'bg-slate-800'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform ${
                    iosSettings.shortcutsIslandEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {iosSettings.shortcutsIslandEnabled && (
              <div className="pt-2.5 border-t border-slate-400/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">Имя команды в iOS:</span>
                  <input
                    type="text"
                    value={iosSettings.shortcutName}
                    onChange={(e) => setIosSettings((s) => ({ ...s, shortcutName: e.target.value }))}
                    className="w-36 bg-slate-900 rounded-lg px-2 py-1 font-mono text-xs text-slate-50"
                  />
                </div>
                <button
                  onClick={() => NativeiOSBridge.triggerShortcutsDynamicIslandTimer(60, iosSettings.shortcutName)}
                  className="w-full py-2 rounded-lg bg-slate-900 text-sky-300 font-semibold"
                >
                  Проверить таймер 60с в Dynamic Island ↗
                </button>
              </div>
            )}
          </div>

          {/* IndexedDB JSON Backup & Safety Snapshots */}
          <div className="p-3.5 rounded-2xl slate-well space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-slate-50">Бэкап данных (JSON)</div>
                <div className="text-[11px] text-slate-400 mt-0.5">Локальный экспорт и восстановление базы</div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={handleExportBackup}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-950 text-xs font-semibold active:scale-95"
                >
                  Экспорт
                </button>
                <button
                  onClick={() => importJsonRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 text-slate-200 text-xs active:scale-95"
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
              <div className="pt-2.5 border-t border-slate-400/10">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                  Автоснимки базы ({snapshots.length}):
                </div>
                <div className="space-y-1.5 max-h-28 overflow-y-auto">
                  {snapshots.slice(0, 3).map((snap) => (
                    <div
                      key={snap.id}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-950/70 text-[11px]"
                    >
                      <span className="text-slate-300 truncate pr-2">{snap.reason}</span>
                      <button
                        onClick={() => void applyBackupPayload(snap.payload, 'Откат к снимку')}
                        className="text-sky-300 hover:underline font-mono shrink-0"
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
      </BottomSheet>

      
  );
};
