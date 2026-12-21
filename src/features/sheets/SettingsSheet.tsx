import React, { useMemo, useRef, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { NativeiOSBridge } from '../../engine/iosBridge';
import { computeRealRestTelemetrySec } from '../../storage/eventLog';
import { openOnboardingModal, openOnboardingTour } from '../../stores/appExternalStores';
import { resetOnboardingTour, type OnboardingGender } from '../../utils/onboardingTour';
import { formatCloudSyncLabel, useProStore } from '../../stores/proStore';
import { getCrashLogs } from '../../utils/crashLogger';
import { listVaultMedia, type VaultMediaItem } from '../../storage/opfsVault';
import type { SnapshotRecord } from '../../storage/db';
import type { FullBackupPayload, IOSSettings } from '../../types';
import type { AccentPreset, VisualTheme } from '../../utils/appHelpers';
import { SettingsAppearanceTab } from './settings/SettingsAppearanceTab';
import { SettingsDataTab } from './settings/SettingsDataTab';
import { SettingsDeviceTab } from './settings/SettingsDeviceTab';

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
  applyBackupPayload: (
    rawIncoming: Partial<FullBackupPayload>,
    reason: string
  ) => Promise<void>;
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

function readSavedProfileGender(): OnboardingGender {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('ironcore_user_profile_v1') : null;
    if (!raw) return 'male';
    const parsed = JSON.parse(raw) as { gender?: unknown };
    return parsed?.gender === 'female' ? 'female' : 'male';
  } catch {
    return 'male';
  }
}

export const SettingsSheet: React.FC<SettingsSheetProps> = ({
  isSettingsSheetOpen,
  setIsSettingsSheetOpen,
  setSheetDragRatio,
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
  const activeGender = useMemo<OnboardingGender>(
    () => readSavedProfileGender(),
    // Re-read whenever sheet opens; keep last value during exit animation
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isSettingsSheetOpen]
  );
  const [subDir, setSubDir] = useState<'none' | 'left' | 'right'>('none');
  const [vaultItems, setVaultItems] = useState<VaultMediaItem[]>([]);
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState<string>('');
  const [shakeMsg, setShakeMsg] = useState<string>('');
  const pro = useProStore();
  const [crashCount, setCrashCount] = useState<number>(() => getCrashLogs().length);
  const [restTelemetry, setRestTelemetry] = useState<{
    avgRestSec: number | null;
    samples: number;
  }>({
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
    subDir === 'right'
      ? 'ic-subtab-from-right'
      : subDir === 'left'
        ? 'ic-subtab-from-left'
        : '';

  const headerSubtitle =
    pro.lastCloudSyncAt || pro.cloudSyncState === 'syncing' || pro.cloudSyncState === 'offline' || pro.cloudSyncState === 'error'
      ? formatCloudSyncLabel(pro.cloudSyncState, pro.lastCloudSyncAt)
      : undefined;

  return (
    <BottomSheet
      isOpen={isSettingsSheetOpen}
      onClose={() => setIsSettingsSheetOpen(false)}
      onDragProgress={setSheetDragRatio}
      title="Настройки"
      subtitle={headerSubtitle}
      hapticsEnabled={iosSettings.hapticsEnabled}
    >
      <div className="space-y-3 mt-1.5 text-xs">
        {/* Native Soft-Filled Segmented Control + Quick Onboarding Access */}
        <div className="space-y-2">
          <div className="slate-well rounded-full p-1">
            <div className="relative grid grid-cols-3">
              <div
                aria-hidden="true"
                style={{
                  width: '33.3333%',
                  transform: `translate3d(${activeTabIdx * 100}%, 0, 0)`,
                  backgroundColor: 'var(--ic-nav-active-bg)',
                  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.16)',
                }}
                className="ic-segmented-thumb pointer-events-none absolute inset-y-0 left-0 rounded-full"
              />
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
                        SETTINGS_TAB_ORDER[tab.id] > SETTINGS_TAB_ORDER[activeTab]
                          ? 'right'
                          : 'left'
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

        </div>

        {activeTab === 'appearance' && (
          <SettingsAppearanceTab
            visualTheme={visualTheme}
            setVisualTheme={setVisualTheme}
            accentPreset={accentPreset}
            setAccentPreset={setAccentPreset}
            iosSettings={iosSettings}
            setIosSettings={setIosSettings}
            subTabAnimClass={subTabAnimClass}
            activeGender={activeGender}
            onOpenCalibration={() => {
              resetOnboardingTour();
              setIsSettingsSheetOpen(false);
              openOnboardingModal();
            }}
            onStartFullTour={() => {
              resetOnboardingTour();
              setIsSettingsSheetOpen(false);
              openOnboardingTour(undefined, 'full');
            }}
          />
        )}

        {activeTab === 'device' && (
          <SettingsDeviceTab
            iosSettings={iosSettings}
            setIosSettings={setIosSettings}
            shakeMsg={shakeMsg}
            setShakeMsg={setShakeMsg}
            pushStatus={pushStatus}
            setPushStatus={setPushStatus}
            subTabAnimClass={subTabAnimClass}
          />
        )}

        {activeTab === 'data' && (
          <SettingsDataTab
            pro={pro}
            iosSettings={iosSettings}
            snapshots={snapshots}
            restTelemetry={restTelemetry}
            vaultItems={vaultItems}
            setVaultItems={setVaultItems}
            vaultTotalBytes={vaultTotalBytes}
            previewVideoUrl={previewVideoUrl}
            setPreviewVideoUrl={setPreviewVideoUrl}
            previewTitle={previewTitle}
            setPreviewTitle={setPreviewTitle}
            previewVideoUrlRef={previewVideoUrlRef}
            isOpenRef={isOpenRef}
            crashCount={crashCount}
            setCrashCount={setCrashCount}
            showAdvancedData={showAdvancedData}
            setShowAdvancedData={setShowAdvancedData}
            importJsonRef={importJsonRef}
            handleExportBackup={handleExportBackup}
            handleExportEncryptedBackup={handleExportEncryptedBackup}
            handleImportBackup={handleImportBackup}
            applyBackupPayload={applyBackupPayload}
            onOpenCycleReport={onOpenCycleReport}
            onExportCycleCsv={onExportCycleCsv}
            setIsSettingsSheetOpen={setIsSettingsSheetOpen}
            subTabAnimClass={subTabAnimClass}
          />
        )}
      </div>
    </BottomSheet>
  );
};
