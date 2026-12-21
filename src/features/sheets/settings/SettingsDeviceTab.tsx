import React from 'react';
import { NativeiOSBridge } from '../../../engine/iosBridge';
import {
  isMotionSensorSupported,
  requestMotionSensorPermission,
} from '../../../services/motionSensors';
import { enableBackgroundPush } from '../../../services/webPush';
import { coopStore } from '../../../stores/coopStore';
import type { CoopNudgePosition, IOSSettings } from '../../../types';

const COOP_NUDGE_POSITIONS: { id: CoopNudgePosition; label: string }[] = [
  { id: 'island', label: 'Остров' },
  { id: 'dock', label: 'Над доком' },
  { id: 'center', label: 'Центр' },
];

interface SettingsDeviceTabProps {
  iosSettings: IOSSettings;
  setIosSettings: React.Dispatch<React.SetStateAction<IOSSettings>>;
  shakeMsg: string;
  setShakeMsg: React.Dispatch<React.SetStateAction<string>>;
  pushStatus: string;
  setPushStatus: React.Dispatch<React.SetStateAction<string>>;
  subTabAnimClass: string;
}

export const SettingsDeviceTab: React.FC<SettingsDeviceTabProps> = ({
  iosSettings,
  setIosSettings,
  shakeMsg,
  setShakeMsg,
  pushStatus,
  setPushStatus,
  subTabAnimClass,
}) => {
  const activeNudgePosIdx = Math.max(
    0,
    COOP_NUDGE_POSITIONS.findIndex(
      (o) => o.id === (iosSettings.coopNudgePosition || 'dock')
    )
  );

  const isQuietGymPreset =
    iosSettings.hapticsEnabled &&
    !iosSettings.soundEffectsEnabled &&
    iosSettings.wakeLockEnabled;
  const isSoundGymPreset =
    iosSettings.hapticsEnabled &&
    iosSettings.soundEffectsEnabled &&
    iosSettings.wakeLockEnabled;

  const applyPreset = (mode: 'quiet' | 'sound') => {
    NativeiOSBridge.haptic('light', true);
    setIosSettings((s) => ({
      ...s,
      hapticsEnabled: true,
      soundEffectsEnabled: mode === 'sound',
      wakeLockEnabled: true,
    }));
  };

  return (
    <div key="device" className={`space-y-3 ${subTabAnimClass}`}>
      {/* Quick Gym Preset */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => applyPreset('quiet')}
          style={
            isQuietGymPreset
              ? {
                  borderColor: 'var(--ic-accent-border)',
                  backgroundColor: 'var(--ic-accent-soft)',
                }
              : undefined
          }
          className={`ic-tactile px-3 py-2 rounded-xl border text-left transition-colors ${
            isQuietGymPreset
              ? 'luma-title'
              : 'luma-surface-tile border-transparent opacity-85 hover:opacity-100'
          }`}
        >
          <div className="text-[11.5px] font-semibold luma-title">
            Тихий зал
          </div>
          <div className="text-[10px] luma-muted">
            Вибро вкл · звук выкл · экран активен
          </div>
        </button>
        <button
          type="button"
          onClick={() => applyPreset('sound')}
          style={
            isSoundGymPreset
              ? {
                  borderColor: 'var(--ic-accent-border)',
                  backgroundColor: 'var(--ic-accent-soft)',
                }
              : undefined
          }
          className={`ic-tactile px-3 py-2 rounded-xl border text-left transition-colors ${
            isSoundGymPreset
              ? 'luma-title'
              : 'luma-surface-tile border-transparent opacity-85 hover:opacity-100'
          }`}
        >
          <div className="text-[11.5px] font-semibold luma-title">
            Со звуком
          </div>
          <div className="text-[10px] luma-muted">
            Вибро + сигнал таймера · экран активен
          </div>
        </button>
      </div>

      {/* Group 1: In the Gym */}
      <div className="space-y-1.5">
        <div className="px-1 text-[10.5px] font-medium uppercase tracking-wider luma-muted">
          В зале
        </div>
        <div className="ic-grouped-section">
          <div className="ic-grouped-row flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="font-medium luma-title">Вибрация</div>
              <div className="text-[11px] luma-muted">
                Отклик на нажатия и подходы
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
              className={`ic-ios-switch shrink-0 ${
                iosSettings.hapticsEnabled ? 'is-on' : ''
              }`}
            >
              <div className="ic-ios-switch-thumb" />
            </button>
          </div>

          <div className="ic-grouped-row flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="font-medium luma-title">Звук таймера</div>
              <div className="text-[11px] luma-muted">
                Короткий сигнал в конце отдыха
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {iosSettings.soundEffectsEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    NativeiOSBridge.playChime(true);
                  }}
                  className="px-2.5 py-1 rounded-full ic-mono-btn text-[11px] font-semibold active:scale-95 transition-transform"
                >
                  Тест
                </button>
              )}
              <button
                type="button"
                role="switch"
                aria-checked={iosSettings.soundEffectsEnabled}
                onClick={() => {
                  const next = !iosSettings.soundEffectsEnabled;
                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                  setIosSettings((s) => ({ ...s, soundEffectsEnabled: next }));
                }}
                className={`ic-ios-switch shrink-0 ${
                  iosSettings.soundEffectsEnabled ? 'is-on' : ''
                }`}
              >
                <div className="ic-ios-switch-thumb" />
              </button>
            </div>
          </div>

          <div className="ic-grouped-row flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="font-medium luma-title">Не гасить экран</div>
              <div className="text-[11px] luma-muted">
                Дисплей остаётся включённым
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={iosSettings.wakeLockEnabled}
              onClick={() => {
                NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                setIosSettings((s) => ({
                  ...s,
                  wakeLockEnabled: !s.wakeLockEnabled,
                }));
              }}
              className={`ic-ios-switch shrink-0 ${
                iosSettings.wakeLockEnabled ? 'is-on' : ''
              }`}
            >
              <div className="ic-ios-switch-thumb" />
            </button>
          </div>

          <div className="ic-grouped-row space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium luma-title">Встряхивание</div>
                <div className="text-[11px] luma-muted">
                  Старт и сброс отдыха жестом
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
                      setShakeMsg('Акселерометр недоступен в этом браузере');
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
                className={`ic-ios-switch shrink-0 ${
                  iosSettings.shakeTimerEnabled ? 'is-on' : ''
                }`}
              >
                <div className="ic-ios-switch-thumb" />
              </button>
            </div>
            {shakeMsg && (
              <div className="text-[11px] luma-muted">{shakeMsg}</div>
            )}
          </div>
        </div>
      </div>

      {/* Group 2: Notifications & Co-op */}
      <div className="space-y-1.5">
        <div className="px-1 text-[10.5px] font-medium uppercase tracking-wider luma-muted">
          Уведомления и Co-op
        </div>
        <div className="ic-grouped-section">
          <div className="ic-grouped-row space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-medium luma-title">Пинги напарника</div>
                <div className="text-[11px] luma-muted">
                  Где показывать короткие фразы
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                  const now = Date.now();
                  const pos = iosSettings.coopNudgePosition || 'dock';
                  coopStore.setLastNudge({
                    from: 'Напарник',
                    label: 'Страхую!',
                    at: now,
                  });
                  window.setTimeout(() => {
                    if (coopStore.getSnapshot().lastNudge?.at === now) {
                      coopStore.setLastNudge(null);
                    }
                  }, pos === 'center' ? 2500 : pos === 'island' ? 3500 : 4500);
                }}
                className="px-2.5 py-1 rounded-full ic-mono-btn text-[11px] font-semibold active:scale-95 transition-transform shrink-0"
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
                  backgroundColor: 'var(--ic-nav-active-bg)',
                  boxShadow: '0 2px 6px rgba(0, 0, 0, 0.16)',
                }}
                className="ic-segmented-thumb pointer-events-none absolute top-1 bottom-1 left-1 rounded-lg"
              />
              {COOP_NUDGE_POSITIONS.map((opt) => {
                const active =
                  (iosSettings.coopNudgePosition || 'dock') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                      setIosSettings((s) => ({
                        ...s,
                        coopNudgePosition: opt.id,
                      }));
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

          <div className="ic-grouped-row space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-medium luma-title">Фоновые Push</div>
                <div className="text-[11px] luma-muted">
                  Напоминание об окончании отдыха
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const res = await enableBackgroundPush();
                  setPushStatus(res.message);
                }}
                className="ic-mono-btn px-3 py-1 rounded-full text-[11px] font-semibold shrink-0 active:scale-95 transition-transform"
              >
                Включить
              </button>
            </div>
            {pushStatus && (
              <div className="text-[11px] luma-muted">{pushStatus}</div>
            )}
          </div>

          <div className="ic-grouped-row space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium luma-title">Dynamic Island</div>
                <div className="text-[11px] luma-muted">
                  Таймер отдыха через Команды iOS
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
                className={`ic-ios-switch shrink-0 ${
                  iosSettings.shortcutsIslandEnabled ? 'is-on' : ''
                }`}
              >
                <div className="ic-ios-switch-thumb" />
              </button>
            </div>

            {iosSettings.shortcutsIslandEnabled && (
              <div className="pt-2.5 border-t border-[var(--ic-card-border)] space-y-2">
                <p className="text-[10.5px] leading-relaxed luma-muted">
                  Укажите название вашей команды iOS, запускающей Live Activity
                  таймера отдыха.
                </p>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] luma-muted shrink-0">
                    Имя команды
                  </span>
                  <input
                    type="text"
                    value={iosSettings.shortcutName}
                    onChange={(e) =>
                      setIosSettings((s) => ({
                        ...s,
                        shortcutName: e.target.value,
                      }))
                    }
                    className="w-40 luma-surface-tile rounded-lg px-2.5 py-1.5 font-mono text-base luma-title focus:outline-none"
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
    </div>
  );
};
