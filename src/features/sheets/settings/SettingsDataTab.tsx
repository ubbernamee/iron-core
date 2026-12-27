import React, { useState } from 'react';
import {
  CameraIcon,
  ChevronDownIcon,
  CloudIcon,
  DownloadIcon,
  RotateCcwIcon,
  UploadIcon,
} from '../../../components/Icons';
import { NativeiOSBridge } from '../../../engine/iosBridge';
import { openLabModal } from '../../../stores/appExternalStores';
import {
  formatCloudSyncLabel,
  formatTierLabel,
  openLegalDocs,
  openProPaywall,
  type ProStoreSnapshot,
} from '../../../stores/proStore';
import { deleteCloudAccount, getCloudAccountInfo } from '../../../services/cloudSync';
import {
  clearAllLocalStorageAndDB,
  type SnapshotRecord,
} from '../../../storage/db';
import {
  deleteVaultMedia,
  readVaultMediaObjectUrl,
  type VaultMediaItem,
} from '../../../storage/opfsVault';
import type { FullBackupPayload, IOSSettings } from '../../../types';
import { buildCrashReportText, clearCrashLogs } from '../../../utils/crashLogger';

interface SettingsDataTabProps {
  pro: ProStoreSnapshot;
  iosSettings: IOSSettings;
  snapshots: SnapshotRecord[];
  restTelemetry: { avgRestSec: number | null; samples: number };
  vaultItems: VaultMediaItem[];
  setVaultItems: React.Dispatch<React.SetStateAction<VaultMediaItem[]>>;
  vaultTotalBytes: number;
  previewVideoUrl: string | null;
  setPreviewVideoUrl: React.Dispatch<React.SetStateAction<string | null>>;
  previewTitle: string;
  setPreviewTitle: React.Dispatch<React.SetStateAction<string>>;
  previewVideoUrlRef: React.MutableRefObject<string | null>;
  isOpenRef: React.MutableRefObject<boolean>;
  crashCount: number;
  setCrashCount: React.Dispatch<React.SetStateAction<number>>;
  showAdvancedData: boolean;
  setShowAdvancedData: React.Dispatch<React.SetStateAction<boolean>>;
  importJsonRef: React.RefObject<HTMLInputElement>;
  handleExportBackup: () => void;
  handleExportEncryptedBackup?: () => void;
  handleImportBackup: (file?: File) => Promise<void>;
  applyBackupPayload: (
    rawIncoming: Partial<FullBackupPayload>,
    reason: string
  ) => Promise<void>;
  onOpenCycleReport?: () => void;
  onExportCycleCsv?: () => void;
  setIsSettingsSheetOpen: React.Dispatch<React.SetStateAction<boolean>>;
  subTabAnimClass: string;
}

function formatSnapshotTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatSnapshotMeta(snap: SnapshotRecord): string {
  const sessions = snap.payload?.workoutSessions?.length ?? 0;
  const programs = snap.payload?.programs?.length ?? 0;
  const parts: string[] = [];
  if (sessions > 0) parts.push(`${sessions} трен.`);
  if (programs > 0) parts.push(`${programs} прог.`);
  if (snap.reason) parts.push(snap.reason);
  return parts.join(' · ') || 'Точка восстановления';
}

export const SettingsDataTab: React.FC<SettingsDataTabProps> = ({
  pro,
  iosSettings,
  snapshots,
  restTelemetry,
  vaultItems,
  setVaultItems,
  vaultTotalBytes,
  previewVideoUrl,
  setPreviewVideoUrl,
  previewTitle,
  setPreviewTitle,
  previewVideoUrlRef,
  isOpenRef,
  crashCount,
  setCrashCount,
  showAdvancedData,
  setShowAdvancedData,
  importJsonRef,
  handleExportBackup,
  handleExportEncryptedBackup,
  handleImportBackup,
  applyBackupPayload,
  onOpenCycleReport,
  onExportCycleCsv,
  setIsSettingsSheetOpen,
  subTabAnimClass,
}) => {
  const [encryptBackup, setEncryptBackup] = useState<boolean>(false);
  const [showAllSnapshots, setShowAllSnapshots] = useState<boolean>(false);
  const [confirmSnapKey, setConfirmSnapKey] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState<boolean>(false);
  const [deleteBusy, setDeleteBusy] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const aiUsed = Math.max(0, pro.entitlement.aiUsed || 0);
  const aiLimit = Math.max(1, pro.entitlement.aiLimit || 1);
  const aiRatio = Math.min(1, aiUsed / aiLimit);

  const latestSnap = snapshots[0] ?? null;
  const olderSnapshots = snapshots.slice(1);
  const getSnapKey = (snap: SnapshotRecord, idx: number) =>
    `${snap.id ?? 's'}-${snap.createdAt}-${idx}`;

  const handleDownloadBackup = () => {
    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
    if (encryptBackup && handleExportEncryptedBackup) {
      handleExportEncryptedBackup();
      return;
    }
    handleExportBackup();
  };

  return (
    <div key="data" className={`space-y-3 ${subTabAnimClass}`}>
      {/* Cloud Status + Photo Scanner Quota (separated cleanly) */}
      <div className="ic-grouped-section">
        <div className="ic-grouped-row flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <CloudIcon className="w-4 h-4 luma-muted shrink-0" />
            <div className="min-w-0">
              <div className="font-medium luma-title flex items-center gap-1.5">
                <span>Облако</span>
                <span className="text-[10px] font-medium luma-muted">
                  · {formatTierLabel(pro.entitlement.tier, pro.entitlement.betaMode)}
                </span>
              </div>
              <div className="text-[11px] luma-muted truncate">
                {formatCloudSyncLabel(pro.cloudSyncState, pro.lastCloudSyncAt)}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsSettingsSheetOpen(false);
              openProPaywall('IRON CORE PRO');
            }}
            className="px-2.5 py-1 rounded-full ic-mono-btn text-[10.5px] font-semibold active:scale-95 transition-transform shrink-0"
          >
            {pro.entitlement.betaMode
              ? 'BETA'
              : pro.entitlement.isPro
                ? 'Управление'
                : 'PRO'}
          </button>
        </div>

        {pro.entitlement.betaMode && (
          <div className="ic-grouped-row">
            <div className="text-[11px] luma-muted">
              Все Pro-функции открыты бесплатно на время беты
            </div>
          </div>
        )}

        <div className="ic-grouped-row space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <CameraIcon className="w-3.5 h-3.5 luma-muted shrink-0" />
              <span className="text-[11.5px] font-medium luma-title">
                Сканер по фото
              </span>
            </div>
            <span className="font-mono tabular text-[11px] luma-muted shrink-0">
              {pro.entitlement.aiUsed}/{pro.entitlement.aiLimit}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full overflow-hidden bg-[var(--ic-track-bg)]">
            <div
              className="ic-bar-gpu h-full w-full rounded-full"
              style={{
                backgroundColor: 'var(--ic-accent)',
                transform: `scaleX(${aiRatio})`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Backups & Restore */}
      <div className="ic-grouped-section">
        <div className="ic-grouped-row space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-medium luma-title">Резервные копии</div>
              <div className="text-[11px] luma-muted">
                Полное сохранение и перенос базы
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownloadBackup}
              style={{
                backgroundColor: 'var(--ic-accent)',
                color: 'var(--ic-accent-fg)',
              }}
              className="ic-tactile flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-[11.5px] font-semibold active:scale-95 transition-transform"
            >
              <DownloadIcon className="w-3.5 h-3.5" />
              <span>Скачать копию</span>
            </button>
            <button
              type="button"
              onClick={() => importJsonRef.current?.click()}
              className="ic-tactile flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl ic-mono-btn text-[11.5px] font-semibold active:scale-95 transition-transform"
            >
              <UploadIcon className="w-3.5 h-3.5" />
              <span>Восстановить</span>
            </button>
            <input
              ref={importJsonRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                void handleImportBackup(file);
              }}
            />
          </div>

          {handleExportEncryptedBackup && (
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="min-w-0">
                <div className="text-[11.5px] font-medium luma-title">
                  С паролем (AES-256)
                </div>
                <div className="text-[10.5px] luma-muted">
                  Зашифрованный файл при скачивании
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={encryptBackup}
                onClick={() => {
                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                  setEncryptBackup((v) => !v);
                }}
                className={`ic-ios-switch shrink-0 ${encryptBackup ? 'is-on' : ''}`}
              >
                <div className="ic-ios-switch-thumb" />
              </button>
            </div>
          )}
        </div>

        {/* Snapshots: single latest row + expandable history + rollback confirm */}
        {latestSnap ? (
          <div className="ic-grouped-row space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <RotateCcwIcon className="w-3.5 h-3.5 luma-muted shrink-0" />
                <div className="min-w-0">
                  <div className="text-[11.5px] font-medium luma-title truncate">
                    Снимок · {formatSnapshotTime(latestSnap.createdAt)}
                  </div>
                  <div className="text-[10.5px] luma-muted truncate">
                    {formatSnapshotMeta(latestSnap)}
                  </div>
                </div>
              </div>

              {confirmSnapKey === getSnapKey(latestSnap, 0) ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      void applyBackupPayload(latestSnap.payload, 'Откат к снимку');
                      setConfirmSnapKey(null);
                    }}
                    style={{
                      backgroundColor: 'var(--ic-status-danger-bg)',
                      borderColor: 'var(--ic-status-danger-border)',
                      color: 'var(--ic-status-danger-ink)',
                    }}
                    className="px-2 py-1 rounded-full border text-[10.5px] font-semibold"
                  >
                    Да
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmSnapKey(null)}
                    className="px-2 py-1 rounded-full luma-surface-tile text-[10.5px] luma-muted"
                  >
                    Нет
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setConfirmSnapKey(getSnapKey(latestSnap, 0));
                  }}
                  className="px-2.5 py-1 rounded-full ic-mono-btn text-[11px] font-medium active:scale-95 transition-transform shrink-0"
                >
                  Откатить
                </button>
              )}
            </div>

            {olderSnapshots.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setShowAllSnapshots((v) => !v);
                    setConfirmSnapKey(null);
                  }}
                  className="w-full py-1.5 px-2.5 rounded-lg luma-surface-tile flex items-center justify-between text-[11px] font-medium luma-muted hover:text-[var(--ic-ink)] transition-colors"
                >
                  <span>История ({snapshots.length})</span>
                  <ChevronDownIcon
                    className={`w-3.5 h-3.5 transition-transform ${
                      showAllSnapshots ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {showAllSnapshots && (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pt-0.5">
                    {olderSnapshots.map((snap, idx) => {
                      const key = getSnapKey(snap, idx + 1);
                      const isConfirming = confirmSnapKey === key;
                      return (
                        <div
                          key={key}
                          className="flex items-center justify-between gap-2 py-1.5 px-2 rounded-lg luma-surface-tile"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium luma-title truncate">
                              {formatSnapshotTime(snap.createdAt)}
                            </div>
                            <div className="text-[10px] luma-muted truncate">
                              {formatSnapshotMeta(snap)}
                            </div>
                          </div>
                          {isConfirming ? (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  void applyBackupPayload(
                                    snap.payload,
                                    'Откат к снимку'
                                  );
                                  setConfirmSnapKey(null);
                                }}
                                style={{
                                  backgroundColor: 'var(--ic-status-danger-bg)',
                                  borderColor: 'var(--ic-status-danger-border)',
                                  color: 'var(--ic-status-danger-ink)',
                                }}
                                className="px-2 py-0.5 rounded-full border text-[10px] font-semibold"
                              >
                                Да
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmSnapKey(null)}
                                className="px-2 py-0.5 rounded-full text-[10px] luma-muted"
                              >
                                Нет
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                NativeiOSBridge.haptic(
                                  'light',
                                  iosSettings.hapticsEnabled
                                );
                                setConfirmSnapKey(key);
                              }}
                              className="text-[10.5px] font-medium luma-muted hover:text-[var(--ic-ink)] underline underline-offset-2 shrink-0"
                            >
                              Откатить
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="ic-grouped-row text-[11px] luma-muted">
            Автоснимки появятся автоматически при изменении программ и весов.
          </div>
        )}
      </div>

      {/* Compact History Export Row */}
      {(onOpenCycleReport || onExportCycleCsv) && (
        <div className="ic-grouped-section">
          <div className="ic-grouped-row flex items-center justify-between gap-2">
            <span className="font-medium luma-title">Экспорт истории</span>
            <div className="flex items-center gap-1.5 shrink-0">
              {onOpenCycleReport && (
                <button
                  type="button"
                  onClick={onOpenCycleReport}
                  className="ic-mono-btn px-2.5 py-1 rounded-full text-[11px] font-semibold active:scale-95 transition-transform"
                >
                  PDF
                </button>
              )}
              {onExportCycleCsv && (
                <button
                  type="button"
                  onClick={onExportCycleCsv}
                  className="luma-surface-tile px-2.5 py-1 rounded-full text-[11px] font-medium active:scale-95 transition-transform"
                >
                  CSV
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Event Log Rest Telemetry */}
      {restTelemetry.avgRestSec ? (
        <div className="ic-grouped-section">
          <div className="ic-grouped-row flex items-center justify-between gap-2">
            <div>
              <div className="font-medium luma-title">Реальный темп отдыха</div>
              <div className="text-[11px] luma-muted">
                По журналу ({restTelemetry.samples} интерв.)
              </div>
            </div>
            <span className="font-mono tabular text-xs font-semibold ic-signal-text">
              {Math.floor(restTelemetry.avgRestSec / 60)}:
              {String(restTelemetry.avgRestSec % 60).padStart(2, '0')}
            </span>
          </div>
        </div>
      ) : null}

      {/* Collapsible Advanced Tools */}
      <button
        type="button"
        onClick={() => {
          NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
          setShowAdvancedData((v) => !v);
        }}
        className="w-full py-2.5 px-3.5 rounded-2xl luma-surface-tile flex items-center justify-between text-xs font-medium luma-muted hover:text-[var(--ic-ink)] transition-colors"
      >
        <span>Дополнительно</span>
        <span className="font-mono text-[11px]">
          {showAdvancedData ? 'Скрыть ↑' : 'Открыть ↓'}
        </span>
      </button>

      {showAdvancedData && (
        <div className="space-y-3">
          <div className="ic-grouped-section">
            <div className="ic-grouped-row flex items-center justify-between gap-2">
              <div>
                <div className="font-medium luma-title">Сохранённые видео</div>
                <div className="text-[11px] luma-muted">
                  На устройстве · {vaultItems.length} (
                  {(vaultTotalBytes / (1024 * 1024)).toFixed(1)} МБ)
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsSettingsSheetOpen(false);
                  openLabModal('video');
                }}
                className="ic-mono-btn px-3 py-1.5 rounded-full text-[11px] font-semibold active:scale-95 transition-transform shrink-0"
              >
                Лаборатория
              </button>
            </div>

            {previewVideoUrl && (
              <div className="ic-grouped-row space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium luma-title truncate">
                    {previewTitle}
                  </span>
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
                      <div className="luma-title font-medium truncate">
                        {item.title}
                      </div>
                      <div className="font-mono text-[10px] luma-muted">
                        {(item.sizeBytes / (1024 * 1024)).toFixed(1)} МБ ·{' '}
                        {item.createdAt.slice(0, 10)}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        NativeiOSBridge.haptic(
                          'light',
                          iosSettings.hapticsEnabled
                        );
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
                Запиши подход на камеру и нажми «Сохранить» — видео останется
                только на телефоне.
              </div>
            )}
          </div>

          <div className="ic-grouped-section">
            <div className="ic-grouped-row flex items-center justify-between gap-2">
              <div>
                <div className="font-medium luma-title">Диагностика ошибок</div>
                <div className="text-[11px] luma-muted">
                  Записей в журнале: {crashCount}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    void NativeiOSBridge.shareText(
                      'IRON CORE Crash Log',
                      buildCrashReportText()
                    );
                  }}
                  className="luma-surface-tile px-2.5 py-1.5 rounded-full text-[11px] font-medium active:scale-95 transition-transform"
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

      {/* Account Deletion (two-step confirmation) */}
      <div className="ic-grouped-section">
        {!confirmDeleteOpen ? (
          <div className="ic-grouped-row flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-medium luma-title">Удалить аккаунт и данные</div>
              <div className="text-[11px] luma-muted">
                Полное удаление профиля, тренировок и локального хранилища
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                setDeleteError(null);
                setConfirmDeleteOpen(true);
              }}
              className="px-3 py-1.5 rounded-full text-[11px] font-semibold border border-rose-500/35 text-rose-400 active:scale-95 transition-transform shrink-0"
            >
              Удалить
            </button>
          </div>
        ) : (
          <div className="ic-grouped-row space-y-2.5">
            <div className="text-[11.5px] leading-relaxed luma-title">
              Это действие необратимо: будут удалены все локальные данные (и облачный аккаунт, если
              вы вошли).
            </div>
            {deleteError && (
              <div className="text-[11px] text-rose-400 leading-snug">{deleteError}</div>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={async () => {
                  NativeiOSBridge.haptic('heavy', iosSettings.hapticsEnabled);
                  setDeleteBusy(true);
                  setDeleteError(null);
                  const acc = await getCloudAccountInfo();
                  if (acc && !acc.isAnonymous) {
                    const res = await deleteCloudAccount();
                    if (!res.ok) {
                      setDeleteBusy(false);
                      setDeleteError(
                        res.message || 'Не удалось удалить аккаунт. Попробуй позже.'
                      );
                      return;
                    }
                  }
                  await clearAllLocalStorageAndDB();
                  window.location.replace(window.location.origin);
                }}
                className="flex-1 h-9 rounded-xl bg-rose-600 text-white text-[11.5px] font-semibold active:scale-95 transition-transform disabled:opacity-50"
              >
                {deleteBusy ? 'Удаление...' : 'Подтвердить удаление'}
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => {
                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                  setConfirmDeleteOpen(false);
                  setDeleteError(null);
                }}
                className="px-3.5 h-9 rounded-xl luma-surface-tile text-[11.5px] font-medium luma-title active:scale-95 transition-transform disabled:opacity-50"
              >
                Отмена
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Legal Footer */}
      <div className="ic-grouped-section">
        <div className="ic-grouped-row flex items-center justify-between gap-2">
          <span className="font-medium luma-title">Правовая информация</span>
          <div className="flex items-center gap-2 text-[11px] luma-muted shrink-0">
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
              Соглашение
            </button>
            <button
              type="button"
              onClick={() => openLegalDocs('consent')}
              className="underline hover:opacity-100"
            >
              Согласие
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
