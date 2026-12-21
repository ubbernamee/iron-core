import React, { useMemo, useRef, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { NativeiOSBridge } from '../../engine/iosBridge';
import { computeRealRestTelemetrySec } from '../../storage/eventLog';
import { openOnboardingModal, openOnboardingTour } from '../../stores/appExternalStores';
import { getOnboardingAssetPaths, resetOnboardingTour, type OnboardingGender } from '../../utils/onboardingTour';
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
  const [maleImgFailed, setMaleImgFailed] = useState(false);
  const [femaleImgFailed, setFemaleImgFailed] = useState(false);
  const activeGender = useMemo(
    () => (isSettingsSheetOpen ? readSavedProfileGender() : 'male'),
    [isSettingsSheetOpen]
  );
  const malePortrait = getOnboardingAssetPaths('male').colorUrl;
  const femalePortrait = getOnboardingAssetPaths('female').colorUrl;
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

          <div
            className="h-14 rounded-2xl bg-black border border-white/[0.08] overflow-hidden flex items-stretch"
            role="group"
            aria-label="Модели атлета и запуск инструктажа"
          >
            {/* Left zone: seamless 2D athlete portraits dissolving into #000000 */}
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                resetOnboardingTour();
                setIsSettingsSheetOpen(false);
                openOnboardingModal();
              }}
              aria-label="Калибровка профиля и 3D-сканер"
              title="Калибровка профиля + тур"
              className="relative flex-1 min-w-0 bg-black overflow-hidden text-left hover:brightness-110 active:opacity-90 transition-opacity"
            >
              <div className="absolute inset-0 flex items-stretch">
                <div className="relative flex-1 min-w-0 overflow-hidden bg-black">
                  {!maleImgFailed && (
                    <img
                      src={malePortrait}
                      alt=""
                      loading="lazy"
                      draggable={false}
                      onError={() => setMaleImgFailed(true)}
                      className={`w-full h-full object-cover object-[50%_18%] select-none pointer-events-none ${
                        activeGender === 'male' ? 'opacity-100' : 'opacity-30'
                      }`}
                    />
                  )}
                </div>
                <div className="relative flex-1 min-w-0 overflow-hidden bg-black">
                  {!femaleImgFailed && (
                    <img
                      src={femalePortrait}
                      alt=""
                      loading="lazy"
                      draggable={false}
                      onError={() => setFemaleImgFailed(true)}
                      className={`w-full h-full object-cover object-[50%_18%] select-none pointer-events-none ${
                        activeGender === 'female' ? 'opacity-100' : 'opacity-30'
                      }`}
                    />
                  )}
                </div>
              </div>
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    'linear-gradient(to right, rgba(0,0,0,0) 58%, rgba(0,0,0,0.92) 100%), linear-gradient(to bottom, rgba(0,0,0,0) 48%, rgba(0,0,0,0.88) 100%)',
                }}
                aria-hidden="true"
              />
            </button>

            {/* Right zone: flat hardware action cells */}
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                resetOnboardingTour();
                setIsSettingsSheetOpen(false);
                openOnboardingModal();
              }}
              aria-label="Калибровка профиля + тур"
              title="Калибровка профиля + тур"
              className="w-12 shrink-0 border-l border-white/[0.07] flex items-center justify-center text-white/70 hover:text-white hover:bg-white/[0.05] active:bg-white/[0.09] transition-colors"
            >
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M2.5 6V3.5a1 1 0 0 1 1-1H6" />
                <path d="M12 2.5h2.5a1 1 0 0 1 1 1V6" />
                <path d="M15.5 12v2.5a1 1 0 0 1-1 1H12" />
                <path d="M6 15.5H3.5a1 1 0 0 1-1-1V12" />
                <circle cx="9" cy="9" r="1" fill="currentColor" stroke="none" />
              </svg>
            </button>

            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                resetOnboardingTour();
                setIsSettingsSheetOpen(false);
                openOnboardingTour(undefined, 'quick');
              }}
              aria-label="Быстрый обзор"
              title="Быстрый обзор"
              className="w-12 shrink-0 border-l border-white/[0.07] flex items-center justify-center text-white/70 hover:text-white hover:bg-white/[0.05] active:bg-white/[0.09] transition-colors"
            >
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" aria-hidden="true">
                <line x1="3.5" y1="4.5" x2="14.5" y2="4.5" />
                <line x1="3.5" y1="7.5" x2="14.5" y2="7.5" />
                <line x1="3.5" y1="10.5" x2="14.5" y2="10.5" />
                <line x1="3.5" y1="13.5" x2="14.5" y2="13.5" />
              </svg>
            </button>

            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                resetOnboardingTour();
                setIsSettingsSheetOpen(false);
                openOnboardingTour(undefined, 'full');
              }}
              aria-label="Полный тур"
              title="Полный тур"
              className="w-12 shrink-0 border-l border-white/[0.07] flex items-center justify-center text-white/70 hover:text-white hover:bg-white/[0.05] active:bg-white/[0.09] transition-colors"
            >
              <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
                <rect x="3.5" y="3.5" width="2.2" height="2.2" rx="0.5" />
                <rect x="7.9" y="3.5" width="2.2" height="2.2" rx="0.5" />
                <rect x="12.3" y="3.5" width="2.2" height="2.2" rx="0.5" />
                <rect x="3.5" y="7.9" width="2.2" height="2.2" rx="0.5" />
                <rect x="7.9" y="7.9" width="2.2" height="2.2" rx="0.5" />
                <rect x="12.3" y="7.9" width="2.2" height="2.2" rx="0.5" />
                <rect x="3.5" y="12.3" width="2.2" height="2.2" rx="0.5" />
                <rect x="7.9" y="12.3" width="2.2" height="2.2" rx="0.5" />
                <rect x="12.3" y="12.3" width="2.2" height="2.2" rx="0.5" />
              </svg>
            </button>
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
