import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatedNumber } from './components/AnimatedNumber';
const PrecisionDial = lazy(() => import('./components/PrecisionDial').then((m) => ({ default: m.PrecisionDial })));
const BarbellWebGL3D = lazy(() => import('./components/BarbellWebGL3D').then((m) => ({ default: m.BarbellWebGL3D })));
const RecipesTab = lazy(() => import('./features/recipes/RecipesTab').then((m) => ({ default: m.RecipesTab })));
const KitchenTab = lazy(() => import('./features/kitchen/KitchenTab').then((m) => ({ default: m.KitchenTab })));
const AnalyticsTab = lazy(() => import('./features/analytics/AnalyticsTab').then((m) => ({ default: m.AnalyticsTab })));
import { WorkoutTab } from './features/workout/WorkoutTab';
const CoopLiveHudBar = lazy(() =>
  import('./components/CoopPartnerView').then((m) => ({ default: m.CoopLiveHudBar }))
);
const CoopNudgeOverlay = lazy(() =>
  import('./components/CoopPartnerView').then((m) => ({ default: m.CoopNudgeOverlay }))
);
const CoopPartnerWorkoutScreen = lazy(() =>
  import('./components/CoopPartnerWorkoutScreen').then((m) => ({ default: m.CoopPartnerWorkoutScreen }))
);
import { coopStore, resolveCoopNudgeIcon, useCoopSelector } from './stores/coopStore';
const ProgramsSheet = lazy(() => import('./features/sheets/ProgramsSheet').then((m) => ({ default: m.ProgramsSheet })));
const SettingsSheet = lazy(() => import('./features/sheets/SettingsSheet').then((m) => ({ default: m.SettingsSheet })));
const CloudCoopSheet = lazy(() => import('./features/sheets/CloudCoopSheet').then((m) => ({ default: m.CloudCoopSheet })));
import { RestTimerEdgeBar } from './components/AnalyticsWidgets';
import { BottomSheet } from './components/BottomSheet';
import { registerAppStageElement, setSheetStageOpen } from './utils/sheetStageBridge';
import { IOSPopoverSelect } from './components/IOSPopoverSelect';
import { ErrorBoundary } from './components/ErrorBoundary';
import { restTimerStore } from './hooks/useRestTimerStore';
import { useThemeSync } from './hooks/useThemeSync';
import { computeGhostPacer } from './engine/ghostPacer';
import { broadcastCrdtEvents, initCrdtEventSync } from './services/crdtSync';
import { computeRealRestTelemetrySec } from './storage/eventLog';
import {
  closeLabModal,
  closeOnboardingTour,
  hasCompletedOnboarding,
  markOnboardingCompleted,
  openOnboardingModal,
  openOnboardingTour,
  setAcwrReport,
  telemetry80Store,
  useAppUI80Selector,
} from './stores/appExternalStores';
import {
  formatCloudSyncLabel,
  refreshEntitlementFromServer,
  setCloudSyncStatus,
  useProSelector,
  openLegalDocs,
} from './stores/proStore';
import { subscribeShakeGesture } from './services/motionSensors';
import { appendActionEvent, popLatestUndoableEvent, MealLogPayload, SetToggledPayload } from './storage/eventLog';
import { runViewTransition } from './utils/viewTransition';
const WorkoutNavigatorSheet = lazy(() =>
  import('./features/sheets/WorkoutNavigatorSheet').then((m) => ({ default: m.WorkoutNavigatorSheet }))
);
const HistoryDateSheet = lazy(() =>
  import('./features/sheets/HistoryDateSheet').then((m) => ({ default: m.HistoryDateSheet }))
);
import type { CustomQuickMealPayload } from './features/sheets/QuickAddMealSheet';
const QuickAddMealSheet = lazy(() =>
  import('./features/sheets/QuickAddMealSheet').then((m) => ({ default: m.QuickAddMealSheet }))
);
import { SystemDialogs } from './features/sheets/SystemDialogs';
import { getDefaultMealSlotByHour } from './utils/kitchenEngine';
import { DraftNumberInput } from './components/DraftNumberInput';
import { parseNumericDraft, sanitizeNumericDraft } from './utils/numericInput';
import { DynamicIslandBar, PendingSetInfo } from './components/DynamicIslandBar';
import { FloatingTabDock } from './components/FloatingTabDock';
import {
  getWinterDaysRemaining,
  resolveWinterModeLevel,
  triggerNewYearFirework,
  triggerWinterFrostBurst,
  triggerWinterSnowball,
} from './utils/winterFx';
const WinterSnowOverlay = lazy(() =>
  import('./components/WinterSnowOverlay').then((m) => ({ default: m.WinterSnowOverlay }))
);
import { SplashScreen } from './components/SplashScreen';
import { hasPassedAuthGate, markAuthGatePassed } from './utils/authGate';
const AuthGateScreen = lazy(() =>
  import('./components/AuthGateScreen').then((m) => ({ default: m.AuthGateScreen }))
);
const WorkoutSummaryModal = lazy(() => import('./components/WorkoutSummaryModal').then((m) => ({ default: m.WorkoutSummaryModal })));
const FormCheckVision = lazy(() => import('./components/FormCheckVision').then((m) => ({ default: m.FormCheckVision })));
const GymFocusModal = lazy(() => import('./components/GymFocusModal').then((m) => ({ default: m.GymFocusModal })));
import type { HudTelemetryTarget } from './components/HudVideoRecorder';
const HudVideoRecorder = lazy(() => import('./components/HudVideoRecorder').then((m) => ({ default: m.HudVideoRecorder })));
const LabVaultModal = lazy(() => import('./components/LabVaultModal').then((m) => ({ default: m.LabVaultModal })));
const OnboardingModal = lazy(() => import('./components/OnboardingModal').then((m) => ({ default: m.OnboardingModal })));
const OnboardingTourOverlay = lazy(() => import('./components/OnboardingTourOverlay').then((m) => ({ default: m.OnboardingTourOverlay })));
import {
  TOUR_SKIP_TOAST_MESSAGE,
  hasCompletedOnboardingTour,
  markOnboardingTourCompleted,
} from './utils/onboardingTour';
const IronCoreProModal = lazy(() => import('./components/IronCoreProModal').then((m) => ({ default: m.IronCoreProModal })));
const LegalDocsModal = lazy(() => import('./components/LegalDocsModal').then((m) => ({ default: m.LegalDocsModal })));
import {
  BoltIcon,
  CameraIcon,
  ClockIcon,
  DropletIcon,
  HeartIcon,
  SearchIcon,
  CartIcon,
  CheckIcon,
  ChevronDownIcon,
  CloudIcon,
  Cube3DIcon,
  DownloadIcon,
  DumbbellIcon,
  FileTextIcon,
  FlameIcon,
  FridgeIcon,
  MicIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  RotateCcwIcon,
  SaveIcon,
  SettingsIcon,
  ShareIcon,
  TrashIcon,
  UploadIcon,
  UsersIcon,
  VideoIcon,
} from './components/Icons';
import {
  isCloudConfigured,
  joinLiveGymRoom,
  CoopExerciseSnapshot,
  LiveGymPeerState,
  LiveGymReaction,
  pullBackupFromCloud,
  pushBackupToCloud,
  initOfflineCloudSync,
  syncNutritionDayReliable,
  syncWorkoutSessionReliable,
  CloudAccountInfo,
  ensureCloudAuthSession,
  APPLE_AUTH_ENABLED,
  OAuthProviderId,
  signInWithOAuthProvider,
  pullAccountStateFromCloud,
  pushAccountStateToCloud,
  subscribeCloudAuthChanges,
  getCloudAccountInfo,
  sendCloudEmailLink,
  signOutCloudAccount,
} from './services/cloudSync';
import { enableBackgroundPush } from './services/webPush';
import type { VoiceCoachController, VoiceCommand } from './services/voiceCoach';
import { LiveAmbientStateSync } from './components/LiveAmbientStateSync';
import { PwaUpdateBanner } from './components/PwaUpdateBanner';
import { CookieConsentBanner } from './components/CookieConsentBanner';
import { BetaInstallBanner } from './components/BetaInstallBanner';
import {
  DEFAULT_EXERCISES,
  DEFAULT_MEAL_TEMPLATES,
  EMPTY_PROGRAM_PLACEHOLDER,
  FRIDGE_PRODUCTS,
  QUICK_PROGRAM_PRESETS,
} from './data/defaults';
import { NativeiOSBridge } from './engine/iosBridge';
import { calculateDOTS, calculateE1RM, calculatePlatesPerSide, roundToStep } from './engine/math';
import { parseUniversalProgram } from './engine/parser';
import {
  createSafetySnapshot,
  CURRENT_SCHEMA_VERSION,
  hydrateFromIndexedDB,
  listSafetySnapshots,
  isPlaceholderProgram,
  mergeBuiltInPrograms,
  scheduleLocalStorageSave,
  scheduleSaveKV,
  saveNutritionDay,
  saveWorkoutSession,
  SnapshotRecord,
} from './storage/db';
import { computeMuscleLoad, MUSCLE_LABELS_RU } from './data/exerciseCatalog';
import {
  normalizeRoomOrSyncCode,
  safeJsonParse,
  sanitizeBackupPayload,
  sanitizePlainText,
  sanitizeUserProfile,
} from './utils/security';
import {
  ACCENT_PRESETS,
  AVATAR_COLORS,
  DAILY_SUPPLEMENTS,
  FREESTYLE_QUICK_EXERCISES,
  RECIPE_CATEGORIES,
  calculateFemaleDOTS,
  extractCookMinutes,
  generateChefRecipe,
  generateUniqueSyncCode,
  getMealSlot,
  getPeerAvatarStyle,
  getTodayDateKey,
  loadLocalJson,
  normalizeExKey,
  scaleIngredientText,
  spawnCelebrationBurst,
  type AccentPreset,
  type BlockOverride,
  type DayOverride,
  type ExtraWorkoutItem,
  type KitchenSubTab,
  type MealSlot,
  type RecipeSortMode,
  type UserProfile,
  type VisualTheme,
} from './utils/appHelpers';
import {
  ExerciseConfig,
  ExerciseId,
  FullBackupPayload,
  IOSSettings,
  MealTemplate,
  MuscleGroupId,
  NutritionDayRecord,
  NutritionLog,
  ProgramPosition,
  BodyMeasurementEntry,
  MorningCheckIn,
  SeasonPhase,
  SetTag,
  ShoppingItem,
  TabId,
  TrainingProgram,
  WorkoutSessionRecord,
} from './types';

function restoreBuiltInMealVideos(list: MealTemplate[]): MealTemplate[] {
  const defaultVideoById = new Map<string, string>();
  for (const d of DEFAULT_MEAL_TEMPLATES) {
    if (d.video) defaultVideoById.set(d.id, d.video);
  }
  let changed = false;
  const next = list.map((m) => {
    if (!m.video && defaultVideoById.has(m.id)) {
      changed = true;
      return { ...m, video: defaultVideoById.get(m.id) };
    }
    return m;
  });
  return changed ? next : list;
}

export default function App() {
  const isNativeApp = NativeiOSBridge.isNativeCapacitor();
  const [isHydrated, setIsHydrated] = useState(false);
  const isLabOpen = useAppUI80Selector((s) => s.isLabOpen);
  const labInitialTab = useAppUI80Selector((s) => s.labInitialTab);
  const isOnboardingOpen = useAppUI80Selector((s) => s.isOnboardingOpen);
  const isTourOpen = useAppUI80Selector((s) => s.isTourOpen);
  const tourGender = useAppUI80Selector((s) => s.tourGender);
  const tourMode = useAppUI80Selector((s) => s.tourMode);
  const [storageBanner, setStorageBanner] = useState<string>('');
  const [undoBanner, setUndoBanner] = useState<string>('');
  const undoTimerRef = useRef<number | null>(null);

  const showUndoBanner = useCallback((label: string, ms = 4500) => {
    setUndoBanner(label);
    if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => {
      setUndoBanner('');
      undoTimerRef.current = null;
    }, ms);
  }, []);

  const [programs, setPrograms] = useState<TrainingProgram[]>([EMPTY_PROGRAM_PLACEHOLDER]);
  const [activeProgramId, setActiveProgramId] = useState<string>('path-100kg');
  const [programPositions, setProgramPositions] = useState<Record<string, ProgramPosition>>({
    'path-100kg': { week: 1, dayIdx: 0 },
  });

  const [exercises, setExercises] = useState<ExerciseConfig[]>(DEFAULT_EXERCISES);
  const [completedSets, setCompletedSets] = useState<Record<string, boolean>>({});
  const [mealTemplates, setMealTemplates] = useState<MealTemplate[]>(DEFAULT_MEAL_TEMPLATES);
  const [nutritionLog, setNutritionLog] = useState<NutritionLog>({
    bodyweight: 78.0,
    dayType: 'workout',
    entries: [DEFAULT_MEAL_TEMPLATES[0]],
  });

  const [iosSettings, setIosSettings] = useState<IOSSettings>({
    hapticsEnabled: true,
    wakeLockEnabled: true,
    shortcutsIslandEnabled: false,
    shortcutName: 'IronCoreTimer',
    soundEffectsEnabled: true,
  });

  const [activeTab, setActiveTab] = useState<TabId>('workout');
  const [tabDir, setTabDir] = useState<'none' | 'left' | 'right'>('none');
  const [isBody3DActive, setIsBody3DActive] = useState<boolean>(false);
  const [splashExiting, setSplashExiting] = useState<boolean>(false);
  const [isAuthGateOpen, setIsAuthGateOpen] = useState<boolean>(false);
  const [isSummaryOpen, setIsSummaryOpen] = useState<boolean>(false);
  const summaryShownKeyRef = useRef<string>('');
  const [readinessShift, setReadinessShift] = useState<number>(0);
  const [bodyMeasurements, setBodyMeasurements] = useState<BodyMeasurementEntry[]>(() => {
    try {
      const raw = localStorage.getItem('ironcore_body_measurements_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [mealPrepPlan, setMealPrepPlan] = useState<Record<string, string[]>>(() => {
    try {
      const raw = localStorage.getItem('ironcore_mealprep_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [seasonPhase, setSeasonPhase] = useState<SeasonPhase>(() => {
    try {
      const v = localStorage.getItem('ironcore_season_phase_v1');
      return v === 'bulk' || v === 'cut' ? v : 'maintain';
    } catch {
      return 'maintain';
    }
  });
  const [morningCheckIn, setMorningCheckIn] = useState<MorningCheckIn | null>(() => {
    try {
      const raw = localStorage.getItem('ironcore_morning_checkin_v1');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [setTags, setSetTags] = useState<Record<string, SetTag>>(() => {
    try {
      const raw = localStorage.getItem('ironcore_set_tags_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [equipmentNotes, setEquipmentNotes] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem('ironcore_equipment_notes_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [progressionStreaks, setProgressionStreaks] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem('ironcore_progression_streaks_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    scheduleLocalStorageSave('ironcore_body_measurements_v1', bodyMeasurements, 320);
  }, [bodyMeasurements]);
  useEffect(() => {
    scheduleLocalStorageSave('ironcore_mealprep_v1', mealPrepPlan, 320);
  }, [mealPrepPlan]);
  useEffect(() => {
    try {
      localStorage.setItem('ironcore_season_phase_v1', seasonPhase);
    } catch {
      // ignore quota errors
    }
  }, [seasonPhase]);
  useEffect(() => {
    if (morningCheckIn) {
      scheduleLocalStorageSave('ironcore_morning_checkin_v1', morningCheckIn, 280);
    }
  }, [morningCheckIn]);
  useEffect(() => {
    scheduleLocalStorageSave('ironcore_set_tags_v1', setTags, 260);
  }, [setTags]);
  useEffect(() => {
    scheduleLocalStorageSave('ironcore_equipment_notes_v1', equipmentNotes, 320);
  }, [equipmentNotes]);
  useEffect(() => {
    scheduleLocalStorageSave('ironcore_progression_streaks_v1', progressionStreaks, 320);
  }, [progressionStreaks]);
  const [recipeCategory, setRecipeCategory] = useState<string>('Все');
  const [checkedIngredients, setCheckedIngredients] = useState<Record<string, boolean>>({});
  const [selectedFridgeItems, setSelectedFridgeItems] = useState<string[]>(['творог', 'яйц', 'курин']);
  const [shoppingList, setShoppingList] = useState<ShoppingItem[]>([]);
  const [newShoppingInput, setNewShoppingInput] = useState<string>('');

  // Sheets, Gym Focus Mode & Z-Depth Recede State
  const [islandExpanded, setIslandExpanded] = useState(false);
  const [isGymFocusOpen, setIsGymFocusOpen] = useState(false);
  const [isFormCheckOpen, setIsFormCheckOpen] = useState(false);
  const [isCloudSheetOpen, setIsCloudSheetOpen] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    const fallbackCode = generateUniqueSyncCode();
    const saved = loadLocalJson<UserProfile | null>('ironcore_user_profile_v1', null);
    if (saved) return sanitizeUserProfile(saved, fallbackCode);
    return {
      name: 'Атлет',
      gender: 'male',
      avatarColor: 'sky',
      syncCode: fallbackCode,
      onboarded: false,
    };
  });
  const [isProfileSheetOpen, setIsProfileSheetOpen] = useState<boolean>(false);
  const [isAvatarMenuOpen, setIsAvatarMenuOpen] = useState<boolean>(false);
  const [showAvatarColorPicker, setShowAvatarColorPicker] = useState<boolean>(false);
  const [syncCodeCopied, setSyncCodeCopied] = useState<boolean>(false);
  const syncCodeCopiedTimerRef = useRef<number | null>(null);
  const avatarMenuRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    return () => {
      if (syncCodeCopiedTimerRef.current !== null) {
        window.clearTimeout(syncCodeCopiedTimerRef.current);
      }
    };
  }, []);
  useEffect(() => {
    if (!isAvatarMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (avatarMenuRef.current && !avatarMenuRef.current.contains(e.target as Node)) {
        setIsAvatarMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [isAvatarMenuOpen]);
  const [syncCode, setSyncCode] = useState<string>(() => {
    const saved = loadLocalJson<UserProfile | null>('ironcore_user_profile_v1', null);
    return normalizeRoomOrSyncCode(saved?.syncCode, 8, 64) || generateUniqueSyncCode();
  });
  const [coopRoomCode, setCoopRoomCode] = useState<string>(() =>
    loadLocalJson<string>('ironcore_coop_room_v1', 'gym-bros')
  );
  const [cloudStatus, setCloudStatus] = useState('');
  const [cloudAccount, setCloudAccount] = useState<CloudAccountInfo | null>(null);
  const [profileAuthLoading, setProfileAuthLoading] = useState<OAuthProviderId | 'signout' | null>(null);
  const [profileAuthMsg, setProfileAuthMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);
  const cloudSyncState = useProSelector((s) => s.cloudSyncState);
  const lastCloudSyncAt = useProSelector((s) => s.lastCloudSyncAt);
  const isPaywallOpen = useProSelector((s) => s.isPaywallOpen);
  const isLegalOpen = useProSelector((s) => s.isLegalOpen);
  const isApplyingRemoteSyncRef = useRef<boolean>(false);
  const accountSyncReadyUserRef = useRef<string | null>(null);
  const lastRemoteUpdatedAtRef = useRef<string | null>(null);
  const stateRevRef = useRef<number>(0);
  const lastPushedRevRef = useRef<number>(-1);
  const lastForegroundPullAtRef = useRef<number>(0);
  const syncDebounceTimerRef = useRef<number | null>(null);
  const [manualSyncing, setManualSyncing] = useState<boolean>(false);
  const snowballComboRef = useRef<{ count: number; lastAt: number }>({ count: 0, lastAt: 0 });
  const daysToNewYear = useMemo(() => getWinterDaysRemaining(), []);
  const winterModeLevel = resolveWinterModeLevel(iosSettings);
  const isWinterActive = winterModeLevel !== 'off';

  const resolvedAvatarSrc =
    userProfile.avatarDataUrl ||
    (cloudAccount && !cloudAccount.isAnonymous ? cloudAccount.avatarUrl : null) ||
    null;

  const handleCustomAvatarSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Выбери изображение (JPG, PNG или WebP)', 2400);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          const size = 256;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
          setUserProfile((p) => ({ ...p, avatarDataUrl: dataUrl }));
          NativeiOSBridge.haptic('success', iosSettings.hapticsEnabled);
          showToast('Аватар обновлён ✓', 2000);
        } catch {
          showToast('Не удалось обработать фото', 2400);
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };
  const [pendingAiMeal, setPendingAiMeal] = useState<MealTemplate | null>(null);
  const [aiBaseMeal, setAiBaseMeal] = useState<MealTemplate | null>(null);
  const [aiPortionScale, setAiPortionScale] = useState<number>(1);
  const [livePeers, setLivePeers] = useState<LiveGymPeerState[]>([]);
  const [isInLiveRoom, setIsInLiveRoom] = useState(false);
  const liveRoomRef = useRef<{
    updateMyState: (s: LiveGymPeerState) => void;
    sendReaction: (emoji: string, label: string) => void;
    passTurn?: (toName: string) => void;
    requestSnapshots?: () => void;
    leave: () => void;
  } | null>(null);
  const coopViewMode = useCoopSelector((s) => s.viewMode);
  const coopRoomMode = useCoopSelector((s) => s.roomMode);
  const coopOneBarMode = useCoopSelector((s) => s.oneBarMode);
  const coopTurnOwner = useCoopSelector((s) => s.turnOwner);
  const coopHasPeers = useCoopSelector((s) => s.peers.length > 0);
  const coopActivePeer = useCoopSelector((s) =>
    s.viewMode === 'partner' || s.viewMode === 'split'
      ? s.peers[s.activePeerIdx] || s.peers[0] || null
      : null
  );
  const coopLastNudge = useCoopSelector((s) => s.lastNudge);
  const [coopPrBanner, setCoopPrBanner] = useState<string | null>(null);
  const [aiFoodLoading, setAiFoodLoading] = useState(false);
  const [activePlateTarget, setActivePlateTarget] = useState<{
    weight: number;
    barbell: number;
    title: string;
  } | null>(null);
  const [activeRecipeSheet, setActiveRecipeSheet] = useState<MealTemplate | null>(null);
  const [recipePortionScale, setRecipePortionScale] = useState<number>(1);
  const [isSettingsSheetOpen, setIsSettingsSheetOpen] = useState(false);
  const [isProgramsSheetOpen, setIsProgramsSheetOpen] = useState(false);
  const [hasOpenedProgramsSheet, setHasOpenedProgramsSheet] = useState(false);
  const [hasOpenedSettingsSheet, setHasOpenedSettingsSheet] = useState(false);
  const [hasOpenedCloudSheet, setHasOpenedCloudSheet] = useState(false);
  const [programsSheetMode, setProgramsSheetMode] = useState<'list' | 'add'>('list');
  const handleDismissCoopNudge = useCallback(() => {
    coopStore.setLastNudge(null);
  }, []);
  const handleFinishWorkoutFromIsland = useCallback(() => {
    setIsWorkoutSummaryOpen(true);
  }, []);
  const handleOpenBarbellFromIsland = useCallback((set: PendingSetInfo) => {
    if (set.weightKg && set.weightKg > 0) {
      setActivePlateTarget({
        weight: set.weightKg,
        barbell: set.barbellWeight || 20,
        title: `${set.exerciseName} · Подход #${set.setNumber}`,
      });
    }
    setIsBarbellSheetOpen(true);
  }, []);
  const handleBackToMyWorkout = useCallback(() => {
    coopStore.setViewMode('me');
  }, []);
  const [snapshots, setSnapshots] = useState<SnapshotRecord[]>([]);
  const [workoutSessions, setWorkoutSessions] = useState<WorkoutSessionRecord[]>([]);
  const [nutritionDays, setNutritionDays] = useState<NutritionDayRecord[]>([]);
  const [selectedHistoryDate, setSelectedHistoryDate] = useState<string | null>(null);
  const [isWorkoutSummaryOpen, setIsWorkoutSummaryOpen] = useState(false);
  const [isCookMode, setIsCookMode] = useState(false);

  // Shockwave set feedback + Day transition direction
  const [recentBurstSetKey, setRecentBurstSetKey] = useState<string | null>(null);
  const [dayTransitionDir, setDayTransitionDir] = useState<'next' | 'prev'>('next');
  const swipeStartXRef = useRef<number | null>(null);
  const swipeStartYRef = useRef<number | null>(null);

  // Add Program state
  const [newProgTitle, setNewProgTitle] = useState('');
  const [newProgBadge, setNewProgBadge] = useState('NEW');
  const [newProgRawText, setNewProgRawText] = useState('');
  const [pdfImportStatus, setPdfImportStatus] = useState('');

  // Timer metadata for session persistence (ticks live in isolated restTimerStore)
  const [timerEndTime, setTimerEndTime] = useState<number | null>(null);
  const [timerTotal, setTimerTotal] = useState<number>(180);

  // Voice Coach (Hands-Free)
  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceLastPhrase, setVoiceLastPhrase] = useState('');
  const voiceCoachRef = useRef<VoiceCoachController | null>(null);
  const voiceCommandHandlerRef = useRef<(cmd: VoiceCommand) => void>(() => {});

  // HUD Video Telemetry Recorder
  const [hudVideoTarget, setHudVideoTarget] = useState<HudTelemetryTarget | null>(null);

  // On-the-fly Workout Overrides & Accessory Weight Memory
  const [dayOverrides, setDayOverrides] = useState<Record<string, DayOverride>>(() =>
    loadLocalJson<Record<string, DayOverride>>('ironcore_day_overrides_v1', {})
  );
  const [weightMemory, setWeightMemory] = useState<Record<string, number>>(() =>
    loadLocalJson<Record<string, number>>('ironcore_weight_memory_v1', {})
  );
  const [editingItemIdx, setEditingItemIdx] = useState<number | null>(null);
  const [isAddingExtraEx, setIsAddingExtraEx] = useState(false);
  const [extraExName, setExtraExName] = useState('');
  const [extraExWeight, setExtraExWeight] = useState<string>('');
  const [extraExReps, setExtraExReps] = useState<number>(10);
  const [extraExSets, setExtraExSets] = useState<number>(3);

  // Freestyle Workout Mode
  const [isFreestyleMode, setIsFreestyleMode] = useState<boolean>(() =>
    loadLocalJson<boolean>('ironcore_freestyle_active_v1', false)
  );
  const [freestyleItems, setFreestyleItems] = useState<ExtraWorkoutItem[]>(() =>
    loadLocalJson<ExtraWorkoutItem[]>('ironcore_freestyle_items_v1', [
      { id: 'fs-init-1', name: 'Жим штанги лежа', note: 'Свободная тренировка', weightKg: 70, reps: 8, sets: 4 },
      { id: 'fs-init-2', name: 'Подтягивания', note: 'Свой вес / с весом', weightKg: null, reps: 10, sets: 4 },
    ])
  );
  const [fsName, setFsName] = useState('');
  const [fsWeight, setFsWeight] = useState('');
  const [fsReps, setFsReps] = useState<number>(10);
  const [fsSets, setFsSets] = useState<number>(3);
  const [isFreestyleBuilderOpen, setIsFreestyleBuilderOpen] = useState(false);

  // Visual Theme (OLED / Obsidian / Titanium) & Accent
  const [visualTheme, setVisualTheme] = useState<VisualTheme>(() =>
    loadLocalJson<VisualTheme>('ironcore_visual_theme_v1', 'graphite')
  );
  const [accentPreset, setAccentPreset] = useState<AccentPreset>(() =>
    loadLocalJson<AccentPreset>('ironcore_accent_preset_v2', 'mono')
  );

  // Kitchen & Recipes Pro States
  const [kitchenSubTab, setKitchenSubTab] = useState<KitchenSubTab>('ration');
  const [isWorkoutToolsOpen, setIsWorkoutToolsOpen] = useState(false);
  const [recipeSearch, setRecipeSearch] = useState('');
  const [recipeSort, setRecipeSort] = useState<RecipeSortMode>('default');
  const [favoriteRecipes, setFavoriteRecipes] = useState<string[]>(() =>
    loadLocalJson<string[]>('ironcore_fav_recipes_v1', [])
  );
  const [waterMl, setWaterMl] = useState<number>(() => {
    const saved = loadLocalJson<{ date: string; ml: number } | null>('ironcore_water_v1', null);
    return saved && saved.date === getTodayDateKey() ? saved.ml : 0;
  });
  const [supplementsDone, setSupplementsDone] = useState<Record<string, boolean>>(() => {
    const saved = loadLocalJson<{ date: string; map: Record<string, boolean> } | null>('ironcore_supps_v1', null);
    return saved && saved.date === getTodayDateKey() ? saved.map : {};
  });
  const [isQuickAddMealOpen, setIsQuickAddMealOpen] = useState(false);
  const [quickAddInitialSlot, setQuickAddInitialSlot] = useState<MealSlot>(() => getDefaultMealSlotByHour());
  const openQuickAddForSlot = useCallback((slot?: MealSlot) => {
    setQuickAddInitialSlot(slot ?? getDefaultMealSlotByHour());
    setIsQuickAddMealOpen(true);
  }, []);

  const [isAddRecipeSheetOpen, setIsAddRecipeSheetOpen] = useState(false);
  const [customRecName, setCustomRecName] = useState('');
  const [customRecCat, setCustomRecCat] = useState('Завтрак');
  const [customRecKcal, setCustomRecKcal] = useState('350');
  const [customRecP, setCustomRecP] = useState('28');
  const [customRecF, setCustomRecF] = useState('10');
  const [customRecC, setCustomRecC] = useState('35');
  const [customRecIng, setCustomRecIng] = useState('');
  const [customRecSteps, setCustomRecSteps] = useState('');
  const [chefRecipe, setChefRecipe] = useState<MealTemplate | null>(null);

  // Native iOS UX Redesign States
  const [isBarbellSheetOpen, setIsBarbellSheetOpen] = useState(false);
  const [isDaySelectorSheetOpen, setIsDaySelectorSheetOpen] = useState(false);
  const [expandedDoneItems, setExpandedDoneItems] = useState<Record<string, boolean>>({});
  const [openMenuIdx, setOpenMenuIdx] = useState<number | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => void;
  } | null>(null);
  const [promptDialog, setPromptDialog] = useState<{
    title: string;
    placeholder: string;
    value: string;
    confirmLabel: string;
    onSubmit: (val: string) => void;
  } | null>(null);

  const showToast = useCallback((msg: string, ms = 3500) => {
    setStorageBanner(msg);
    setTimeout(() => setStorageBanner((prev) => (prev === msg ? '' : prev)), ms);
  }, []);



  // Hydrate everything from IndexedDB
  useEffect(() => {
    let alive = true;
    hydrateFromIndexedDB()
      .then(async (data) => {
        if (!alive) return;
        setPrograms(data.programs);
        setExercises(data.exercises);
        setCompletedSets(data.completedSets);
        setMealTemplates(data.mealTemplates);
        setNutritionLog(data.nutritionLog);
        if (Array.isArray(data.workoutSessions)) setWorkoutSessions(data.workoutSessions);
        if (Array.isArray(data.nutritionDays)) setNutritionDays(data.nutritionDays);

        const s = data.session;
        if (s.activeProgramId) setActiveProgramId(s.activeProgramId);
        if (s.programPositions) setProgramPositions(s.programPositions);
        if (typeof s.readinessShift === 'number') setReadinessShift(s.readinessShift);
        if (s.recipeCategory) setRecipeCategory(s.recipeCategory);
        if (s.checkedIngredients) setCheckedIngredients(s.checkedIngredients);
        if (s.selectedFridgeItems) setSelectedFridgeItems(s.selectedFridgeItems);
        if (Array.isArray(s.shoppingList)) setShoppingList(s.shoppingList);
        if (s.activeTab) setActiveTab(s.activeTab);
        if (s.iosSettings) setIosSettings((prev) => ({ ...prev, ...s.iosSettings }));

        if (s.timerEndTime) {
          const rem = Math.max(0, Math.round((s.timerEndTime - Date.now()) / 1000));
          if (rem > 0) {
            setTimerEndTime(s.timerEndTime);
            setTimerTotal(s.timerTotal || 180);
            restTimerStore.hydrate(s.timerEndTime, s.timerTotal || 180);
          }
        }

        if (data.migratedFromLocalStorage) {
          setStorageBanner('Данные перенесены в IndexedDB ✓');
          setTimeout(() => setStorageBanner(''), 4000);
        }

        // Release UI immediately without waiting on multi-MB backup snapshots or cloud queue
        setIsHydrated(true);
        // Trigger luxury Auth Gate -> 15-sec onboarding only for brand-new users with zero completed sets and no sessions
        if (
          !hasCompletedOnboarding() &&
          Object.keys(data.completedSets || {}).length === 0 &&
          (!data.workoutSessions || data.workoutSessions.length === 0)
        ) {
          if (!hasPassedAuthGate()) {
            void getCloudAccountInfo().then((acc) => {
              if (!alive) return;
              if (acc && !acc.isAnonymous) {
                markAuthGatePassed();
                window.setTimeout(() => {
                  if (alive) openOnboardingModal();
                }, 700);
              } else {
                setIsAuthGateOpen(true);
              }
            });
          } else {
            window.setTimeout(() => {
              if (alive) openOnboardingModal();
            }, 900);
          }
        }
        window.setTimeout(() => {
          if (alive) {
            initOfflineCloudSync();
            void refreshEntitlementFromServer();
          }
        }, 1200);
      })
      .catch(() => {
        if (alive) setIsHydrated(true);
      });

    return () => {
      alive = false;
    };
  }, []);

  // Auto-restore built-in recipe videos if a previous sync stripped relative video_files/ paths
  useEffect(() => {
    setMealTemplates((prev) => restoreBuiltInMealVideos(prev));
  }, []);

  // Keep cloudAccount live across OAuth redirects, reloads, and sign-in/sign-out
  useEffect(() => {
    let unsub: (() => void) | null = null;
    let alive = true;
    void subscribeCloudAuthChanges((acc) => {
      if (!alive) return;
      setCloudAccount(acc);
      if (acc && !acc.isAnonymous) {
        markAuthGatePassed();
        setIsAuthGateOpen(false);
      }
    }).then((fn) => {
      if (alive) unsub = fn;
      else fn();
    });
    return () => {
      alive = false;
      if (unsub) unsub();
    };
  }, []);

  useEffect(() => {
    if (isProfileSheetOpen) {
      void getCloudAccountInfo().then((acc) => setCloudAccount(acc));
    }
  }, [isProfileSheetOpen]);

  // Sync unified accent across Dark & Light Luma themes
  useThemeSync(visualTheme, accentPreset);

  // Load IndexedDB safety snapshots lazily only when Settings opens (avoids reading multi-MB backups on startup)
  useEffect(() => {
    if (!isSettingsSheetOpen) return;
    let active = true;
    void listSafetySnapshots().then((snaps) => {
      if (active) setSnapshots(snaps);
    });
    return () => {
      active = false;
    };
  }, [isSettingsSheetOpen]);

  // Seamless backward-compat redirect if an old session saved activeTab === 'recipes'
  useEffect(() => {
    if (activeTab === 'recipes') {
      setActiveTab('fridge');
      setKitchenSubTab('recipes');
    }
  }, [activeTab]);

  useEffect(() => {
    try {
      localStorage.setItem('ironcore_user_profile_v1', JSON.stringify(userProfile));
    } catch {}
  }, [userProfile]);

  useEffect(() => {
    try {
      localStorage.setItem('ironcore_coop_room_v1', JSON.stringify(coopRoomCode));
    } catch {}
  }, [coopRoomCode]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const inviteCode = params.get('coop');
    if (inviteCode && inviteCode.trim().length >= 4) {
      setCoopRoomCode(inviteCode.trim().toUpperCase().slice(0, 32));
      setIsCloudSheetOpen(true);
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('ironcore_fav_recipes_v1', JSON.stringify(favoriteRecipes));
    } catch {}
  }, [favoriteRecipes]);

  useEffect(() => {
    try {
      localStorage.setItem('ironcore_water_v1', JSON.stringify({ date: getTodayDateKey(), ml: waterMl }));
    } catch {}
  }, [waterMl]);

  useEffect(() => {
    try {
      localStorage.setItem('ironcore_supps_v1', JSON.stringify({ date: getTodayDateKey(), map: supplementsDone }));
    } catch {}
  }, [supplementsDone]);

  useEffect(() => {
    scheduleLocalStorageSave('ironcore_day_overrides_v1', dayOverrides, 280);
  }, [dayOverrides]);

  useEffect(() => {
    scheduleLocalStorageSave('ironcore_weight_memory_v1', weightMemory, 280);
  }, [weightMemory]);

  useEffect(() => {
    try {
      localStorage.setItem('ironcore_freestyle_active_v1', JSON.stringify(isFreestyleMode));
    } catch {}
  }, [isFreestyleMode]);

  useEffect(() => {
    scheduleLocalStorageSave('ironcore_freestyle_items_v1', freestyleItems, 280);
  }, [freestyleItems]);

  // Persist slices asynchronously to IndexedDB with guaranteed pagehide/visibility flush
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.winter = isWinterActive ? '1' : '0';
    }
  }, [isWinterActive]);

  useEffect(() => {
    if (!isHydrated) return;
    scheduleSaveKV('programs', programs, 320);
  }, [isHydrated, programs]);

  useEffect(() => {
    if (!isHydrated) return;
    scheduleSaveKV('exercises', exercises, 260);
  }, [isHydrated, exercises]);

  useEffect(() => {
    if (!isHydrated) return;
    scheduleSaveKV('completedSets', completedSets, 200);
  }, [isHydrated, completedSets]);

  useEffect(() => {
    if (!isHydrated) return;
    scheduleSaveKV('mealTemplates', mealTemplates, 320);
  }, [isHydrated, mealTemplates]);

  useEffect(() => {
    if (!isHydrated) return;
    scheduleSaveKV('nutritionLog', nutritionLog, 260);
  }, [isHydrated, nutritionLog]);

  useEffect(() => {
    if (!isHydrated) return;
    scheduleSaveKV(
      'session',
      {
        activeTab,
        activeProgramId,
        programPositions,
        readinessShift,
        recipeCategory,
        checkedIngredients,
        selectedFridgeItems,
        shoppingList,
        timerEndTime,
        timerTotal,
        iosSettings,
      },
      260
    );
  }, [
    isHydrated,
    activeTab,
    activeProgramId,
    programPositions,
    readinessShift,
    recipeCategory,
    checkedIngredients,
    selectedFridgeItems,
    shoppingList,
    timerEndTime,
    timerTotal,
    iosSettings,
  ]);

  const isAnySheetOpen = isProgramsSheetOpen || Boolean(activeRecipeSheet) || isSettingsSheetOpen || isCloudSheetOpen || isBarbellSheetOpen || isDaySelectorSheetOpen || Boolean(confirmDialog) || Boolean(promptDialog) || isProfileSheetOpen || isQuickAddMealOpen || isAddRecipeSheetOpen || isWorkoutSummaryOpen || Boolean(selectedHistoryDate);
  const isAnyModalOpen =
    isAnySheetOpen ||
    Boolean(pendingAiMeal) ||
    isGymFocusOpen ||
    isFormCheckOpen ||
    Boolean(hudVideoTarget) ||
    isSummaryOpen ||
    isLabOpen ||
    isOnboardingOpen ||
    isAuthGateOpen ||
    isPaywallOpen ||
    isLegalOpen;

  useEffect(() => {
    setSheetStageOpen(isAnySheetOpen);
  }, [isAnySheetOpen]);

  // Latch lazy sheets open once first triggered so BottomSheet exit transitions play smoothly
  useEffect(() => {
    if (isProgramsSheetOpen) setHasOpenedProgramsSheet(true);
  }, [isProgramsSheetOpen]);
  useEffect(() => {
    if (isSettingsSheetOpen) setHasOpenedSettingsSheet(true);
  }, [isSettingsSheetOpen]);
  useEffect(() => {
    if (isCloudSheetOpen) setHasOpenedCloudSheet(true);
  }, [isCloudSheetOpen]);

  // WebGL 60 FPS relief flag on <html> while 3D Anatomy or 3D Barbell sheet is active
  const isWebglActive = (activeTab === 'calc' && isBody3DActive) || isBarbellSheetOpen;
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (isWebglActive) {
      root.dataset.webglActive = 'true';
    } else {
      delete root.dataset.webglActive;
    }
    return () => {
      delete root.dataset.webglActive;
    };
  }, [isWebglActive]);

  const navigateToTab = useCallback(
    (nextTab: TabId, explicitDir?: 'left' | 'right') => {
      if (nextTab === activeTab) return;
      const tabOrder: Record<TabId, number> = { workout: 0, fridge: 1, recipes: 1, calc: 2 };
      const curIdx = tabOrder[activeTab] ?? 0;
      const nextIdx = tabOrder[nextTab] ?? 0;
      const dir: 'left' | 'right' = explicitDir ?? (nextIdx >= curIdx ? 'right' : 'left');
      runViewTransition(
        (usedNativeVt) => {
          // When native desktop View Transition handles the morph, skip CSS slide to avoid double-animation
          setTabDir(usedNativeVt ? 'none' : dir);
          setActiveTab(nextTab);
        },
        dir === 'right' ? 'tab-right' : 'tab-left'
      );
    },
    [activeTab]
  );

  const activeProgram = useMemo(
    () => programs.find((p) => p.id === activeProgramId) || programs[0] || EMPTY_PROGRAM_PLACEHOLDER,
    [programs, activeProgramId]
  );

  const currentPos = programPositions[activeProgram.id] || { week: 1, dayIdx: 0 };
  const selectedWeek = currentPos.week;
  const selectedDayIdx = currentPos.dayIdx;

  const setSelectedWeek = (weekNum: number) => {
    const dir = weekNum >= selectedWeek ? 'next' : 'prev';
    runViewTransition(() => {
      setDayTransitionDir(dir);
      setProgramPositions((prev) => ({
        ...prev,
        [activeProgram.id]: { week: weekNum, dayIdx: 0 },
      }));
    }, dir === 'next' ? 'tab-right' : 'tab-left');
  };

  const setSelectedDayIdx = (dayIdx: number) => {
    const dir = dayIdx >= selectedDayIdx ? 'next' : 'prev';
    runViewTransition(() => {
      setDayTransitionDir(dir);
      setProgramPositions((prev) => ({
        ...prev,
        [activeProgram.id]: { ...(prev[activeProgram.id] || { week: 1 }), dayIdx },
      }));
    }, dir === 'next' ? 'tab-right' : 'tab-left');
  };

  const handleSwitchProgram = (progId: string) => {
    NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
    setIsFreestyleMode(false);
    setActiveProgramId(progId);
    navigateToTab('workout');
    setIsProgramsSheetOpen(false);
  };

  const parsedNewProgramWeeks = useMemo(() => {
    if (!newProgRawText.trim()) return [];
    return parseUniversalProgram(newProgRawText);
  }, [newProgRawText]);

  const parsedNewStats = useMemo(() => {
    const wCount = parsedNewProgramWeeks.length;
    const dCount = parsedNewProgramWeeks.reduce((s, w) => s + w.days.length, 0);
    const exCount = parsedNewProgramWeeks.reduce(
      (s, w) => s + w.days.reduce((sd, d) => sd + d.items.length, 0),
      0
    );
    return { wCount, dCount, exCount };
  }, [parsedNewProgramWeeks]);

  const handlePdfProgramUpload = async (file?: File) => {
    if (!file) return;
    setPdfImportStatus('Читаем PDF...');
    try {
      const buf = await file.arrayBuffer();
      const { extractTextFromPdfArrayBuffer } = await import('./engine/pdfImport');
      const txt = await extractTextFromPdfArrayBuffer(buf);
      if (!txt.trim()) {
        setPdfImportStatus('В PDF нет текстового слоя (возможно, скан-картинка). Вставь текст ниже.');
        return;
      }
      setNewProgRawText(txt);
      if (!newProgTitle.trim()) {
        setNewProgTitle(file.name.replace(/\.pdf$/i, '').slice(0, 28));
      }
      setPdfImportStatus(`Загружен: ${file.name}`);
      NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setPdfImportStatus(`Ошибка PDF: ${msg}`);
    }
  };

  const buildCurrentPayload = useCallback(
    (): FullBackupPayload => ({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      programs: programs.filter((p) => !isPlaceholderProgram(p)),
      activeProgramId,
      programPositions,
      exercises,
      completedSets,
      mealTemplates,
      nutritionLog,
      shoppingList,
      iosSettings,
      dayOverrides,
      weightMemory,
      freestyleItems,
      isFreestyleMode,
      userProfile,
      favoriteRecipes,
      waterMl,
      supplementsDone,
      visualTheme,
      accentPreset,
      coopRoomCode,
      bodyMeasurements,
      mealPrepPlan,
      seasonPhase,
      morningCheckIn,
      setTags,
      equipmentNotes,
      progressionStreaks,
    }),
    [
      programs,
      activeProgramId,
      programPositions,
      exercises,
      completedSets,
      mealTemplates,
      nutritionLog,
      shoppingList,
      iosSettings,
      dayOverrides,
      weightMemory,
      freestyleItems,
      isFreestyleMode,
      userProfile,
      favoriteRecipes,
      waterMl,
      supplementsDone,
      visualTheme,
      accentPreset,
      coopRoomCode,
      bodyMeasurements,
      mealPrepPlan,
      seasonPhase,
      morningCheckIn,
      setTags,
      equipmentNotes,
      progressionStreaks,
    ]
  );

  const handleSaveNewProgram = async () => {
    if (parsedNewProgramWeeks.length === 0) return;
    const id = `prog-${Date.now()}`;
    const title = newProgTitle.trim() || `Программа #${programs.length + 1}`;
    const badge = (newProgBadge.trim() || `${parsedNewStats.wCount} НЕД`).slice(0, 8).toUpperCase();
    const newProg: TrainingProgram = {
      id,
      title,
      badge,
      description: `${parsedNewStats.wCount} нед. · ${parsedNewStats.dCount} трен. дней`,
      isBuiltIn: false,
      weeks: parsedNewProgramWeeks,
    };
    await createSafetySnapshot(`Перед добавлением «${title}»`, buildCurrentPayload());
    setPrograms((prev) => [...prev, newProg]);
    setProgramPositions((prev) => ({ ...prev, [id]: { week: 1, dayIdx: 0 } }));
    setActiveProgramId(id);
    navigateToTab('workout');
    setNewProgTitle('');
    setNewProgBadge('NEW');
    setNewProgRawText('');
    setPdfImportStatus('');
    setProgramsSheetMode('list');
    setIsProgramsSheetOpen(false);
    setSnapshots(await listSafetySnapshots());
    NativeiOSBridge.haptic('heavy', iosSettings.hapticsEnabled);
  };

  const handleDeleteProgram = (progId: string) => {
    const target = programs.find((p) => p.id === progId);
    if (!target || target.isBuiltIn) return;
    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
    setConfirmDialog({
      title: 'Удалить программу?',
      message: `Программа «${target.title}» будет удалена. Перед удалением создастся автоснимок.`,
      confirmLabel: 'Удалить',
      danger: true,
      onConfirm: async () => {
        setConfirmDialog(null);
        await createSafetySnapshot(`Перед удалением «${target.title}»`, buildCurrentPayload());
        NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
        setPrograms((prev) => prev.filter((p) => p.id !== progId));
        if (activeProgramId === progId) setActiveProgramId('path-100kg');
        setSnapshots(await listSafetySnapshots());
        showToast(`Программа «${target.title}» удалена`);
      },
    });
  };

  useEffect(() => {
    const shouldKeepAwake = iosSettings.wakeLockEnabled || isCookMode;
    void NativeiOSBridge.setKeepAwake(shouldKeepAwake);
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && shouldKeepAwake) {
        void NativeiOSBridge.setKeepAwake(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      void NativeiOSBridge.setKeepAwake(false);
    };
  }, [iosSettings.wakeLockEnabled, isCookMode]);

  const weekObj = useMemo(
    () => activeProgram.weeks.find((w) => w.week === selectedWeek) || activeProgram.weeks[0],
    [activeProgram, selectedWeek]
  );
  const dayObj = weekObj.days[selectedDayIdx] || weekObj.days[0];

  const handleWorkoutTouchStart = (e: React.TouchEvent) => {
    swipeStartXRef.current = e.touches[0].clientX;
    swipeStartYRef.current = e.touches[0].clientY;
  };
  const handleWorkoutTouchEnd = (e: React.TouchEvent) => {
    if (swipeStartXRef.current === null || swipeStartYRef.current === null) return;
    const dx = e.changedTouches[0].clientX - swipeStartXRef.current;
    const dy = e.changedTouches[0].clientY - swipeStartYRef.current;
    swipeStartXRef.current = null;
    swipeStartYRef.current = null;
    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0 && selectedDayIdx < weekObj.days.length - 1) {
        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
        setSelectedDayIdx(selectedDayIdx + 1);
      } else if (dx > 0 && selectedDayIdx > 0) {
        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
        setSelectedDayIdx(selectedDayIdx - 1);
      }
    }
  };

  const progKeyPrefix = isFreestyleMode
    ? 'freestyle-'
    : activeProgram.id === 'path-100kg'
    ? ''
    : `${activeProgram.id}-`;

  const currentDayStorageKey = `${activeProgram.id}-w${weekObj.week}-d${selectedDayIdx}`;
  const currentDayOverride = dayOverrides[currentDayStorageKey];

  const computedDayItems = useMemo(() => {
    if (isFreestyleMode) {
      return freestyleItems.map((fi, itemIdx) => ({
        name: fi.name,
        exId: null as ExerciseId | null,
        blocks: [{ pct: 0, reps: fi.reps, sets: fi.sets }],
        isBase: false,
        note: fi.note || '',
        exName: fi.name,
        oneRepMax: null as number | null,
        isExtra: true,
        extraId: fi.id,
        rememberedWeight: weightMemory[normalizeExKey(fi.name)] ?? null,
        computedBlocks: [
          {
            pct: 0,
            reps: fi.reps,
            sets: fi.sets,
            effectivePct: 0,
            weightKg: fi.weightKg,
            barbellWeight: 20,
            oneRepMax: null as number | null,
            blockKey: `freestyle-w0-d0-i${itemIdx}-b0`,
          },
        ],
      }));
    }

    const baseMapped = dayObj.items.map((item, itemIdx) => {
      const itemOv = currentDayOverride?.items?.[itemIdx];
      const finalName = itemOv?.name !== undefined ? itemOv.name : item.name;
      const finalNote = itemOv?.note !== undefined ? itemOv.note : item.note;
      const ex = item.exId ? exercises.find((e) => e.id === item.exId) : null;
      const memKey = normalizeExKey(finalName);
      const rememberedWeight = weightMemory[memKey] ?? null;

      const computedBlocks = item.blocks.map((b, bIdx) => {
        const bOv = itemOv?.blocks?.[bIdx];
        const finalReps = bOv?.reps !== undefined ? bOv.reps : b.reps;
        const finalSets = bOv?.sets !== undefined ? bOv.sets : b.sets;

        if (!ex || !b.pct || b.pct <= 0) {
          const finalWeight =
            bOv?.weightKg !== undefined ? bOv.weightKg : rememberedWeight;
          return {
            ...b,
            reps: finalReps,
            sets: finalSets,
            effectivePct: 0,
            weightKg: finalWeight,
            barbellWeight: 20,
            oneRepMax: null as number | null,
            blockKey: `${progKeyPrefix}w${weekObj.week}-d${selectedDayIdx}-i${itemIdx}-b${bIdx}`,
          };
        }
        const effectivePct = Math.max(30, b.pct + readinessShift);
        const rawKg = (ex.oneRepMax * effectivePct) / 100;
        const calcWeight = roundToStep(rawKg, ex.step, ex.barbellWeight);
        const finalWeight = bOv?.weightKg !== undefined ? bOv.weightKg : calcWeight;
        return {
          ...b,
          reps: finalReps,
          sets: finalSets,
          effectivePct,
          weightKg: finalWeight,
          barbellWeight: ex.barbellWeight,
          oneRepMax: ex.oneRepMax,
          blockKey: `${progKeyPrefix}w${weekObj.week}-d${selectedDayIdx}-i${itemIdx}-b${bIdx}`,
        };
      });
      return {
        ...item,
        name: finalName,
        note: finalNote,
        exName: ex ? ex.name : finalName,
        oneRepMax: ex ? ex.oneRepMax : null,
        isExtra: false,
        extraId: undefined as string | undefined,
        rememberedWeight,
        computedBlocks,
      };
    });

    const extraList = currentDayOverride?.extraItems || [];
    const extraMapped = extraList.map((ei, eIdx) => {
      const itemIdx = baseMapped.length + eIdx;
      return {
        name: ei.name,
        exId: null as ExerciseId | null,
        blocks: [{ pct: 0, reps: ei.reps, sets: ei.sets }],
        isBase: false,
        note: ei.note || 'Добавлено на сегодня',
        exName: ei.name,
        oneRepMax: null as number | null,
        isExtra: true,
        extraId: ei.id,
        rememberedWeight: weightMemory[normalizeExKey(ei.name)] ?? null,
        computedBlocks: [
          {
            pct: 0,
            reps: ei.reps,
            sets: ei.sets,
            effectivePct: 0,
            weightKg: ei.weightKg,
            barbellWeight: 20,
            oneRepMax: null as number | null,
            blockKey: `${progKeyPrefix}w${weekObj.week}-d${selectedDayIdx}-i${itemIdx}-b0`,
          },
        ],
      };
    });

    return [...baseMapped, ...extraMapped];
  }, [
    isFreestyleMode,
    freestyleItems,
    dayObj,
    exercises,
    readinessShift,
    progKeyPrefix,
    weekObj.week,
    selectedDayIdx,
    currentDayOverride,
    weightMemory,
  ]);

  const flatDaySets = useMemo<PendingSetInfo[]>(() => {
    const list: PendingSetInfo[] = [];
    computedDayItems.forEach((item, itemIdx) => {
      item.computedBlocks.forEach((b) => {
        for (let sIdx = 0; sIdx < b.sets; sIdx++) {
          const setKey = `${b.blockKey}-s${sIdx}`;
          list.push({
            setKey,
            itemIdx,
            exerciseName: item.name,
            isBase: item.isBase,
            setNumber: sIdx + 1,
            totalSetsInBlock: b.sets,
            reps: b.reps,
            effectivePct: b.effectivePct,
            weightKg: b.weightKg,
            barbellWeight: b.barbellWeight || 20,
            done: Boolean(completedSets[setKey]),
          });
        }
      });
    });
    return list;
  }, [computedDayItems, completedSets]);

  const todayMuscleLoad = useMemo(() => {
    const logged = computedDayItems
      .map((item) => {
        const doneSets = item.computedBlocks.flatMap((b) =>
          Array.from({ length: b.sets })
            .map((_, sIdx) => ({ key: `${b.blockKey}-s${sIdx}`, weightKg: b.weightKg, reps: b.reps }))
            .filter((s) => Boolean(completedSets[s.key]))
            .map(({ weightKg, reps }) => ({ weightKg, reps }))
        );
        return { name: item.name, sets: doneSets };
      })
      .filter((e) => e.sets.length > 0);
    return computeMuscleLoad(logged);
  }, [computedDayItems, completedSets]);

  const weekMuscleLoad = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);
    const cutoffKey = cutoff.toISOString().slice(0, 10);
    const acc: Partial<Record<MuscleGroupId, number>> = {};
    for (const s of workoutSessions) {
      if (s.date < cutoffKey || !s.muscleLoad) continue;
      for (const [m, val] of Object.entries(s.muscleLoad) as [MuscleGroupId, number][]) {
        acc[m] = (acc[m] || 0) + (val || 0);
      }
    }
    const maxV = Math.max(1, ...Object.values(acc).map((v) => v || 0));
    const norm: Partial<Record<MuscleGroupId, number>> = {};
    for (const [m, val] of Object.entries(acc) as [MuscleGroupId, number][]) {
      norm[m] = Math.min(100, Math.round(((val || 0) / maxV) * 100));
    }
    return norm;
  }, [workoutSessions]);

  const prevNutritionDay = useMemo(() => {
    const today = getTodayDateKey();
    return nutritionDays.find((d) => d.date !== today && Array.isArray(d.entries) && d.entries.length > 0) || null;
  }, [nutritionDays]);

  const handleRepeatYesterdayMeals = () => {
    if (!prevNutritionDay || prevNutritionDay.entries.length === 0) return;
    NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
    const cloned = prevNutritionDay.entries.map((m, idx) => ({
      ...m,
      uid: Date.now() + idx + Math.random(),
    }));
    setNutritionLog((prev) => ({
      ...prev,
      entries: [...prev.entries, ...cloned],
    }));
    showToast(`Скопировано ${cloned.length} блюд из ${prevNutritionDay.date} ✓`);
  };

  // Whoop-style Recovery & Strain Index (0..100%) + Oura Advisor verdict
  const recoveryIndex = useMemo(() => {
    const today = getTodayDateKey();
    const lastSess = workoutSessions.find((s) => s.date !== today && s.completedSets > 0);
    let daysSinceLast = 3;
    if (lastSess) {
      daysSinceLast = Math.max(
        0,
        Math.round((new Date(today).getTime() - new Date(lastSess.date).getTime()) / (1000 * 60 * 60 * 24))
      );
    }

    const weekEntries = Object.entries(weekMuscleLoad) as [MuscleGroupId, number][];
    const peakEntry = weekEntries.sort((a, b) => (b[1] || 0) - (a[1] || 0))[0];
    const avgWeekLoad =
      weekEntries.length > 0
        ? weekEntries.reduce((s, [, v]) => s + (v || 0), 0) / weekEntries.length
        : 0;

    let score = 76;
    if (daysSinceLast === 0) score -= 18;
    else if (daysSinceLast === 1) score -= 6;
    else if (daysSinceLast >= 2) score += 10;

    score -= Math.round(avgWeekLoad * 0.16);

    if (prevNutritionDay) {
      const targetP = Math.round((nutritionLog.bodyweight || 78) * 1.8);
      if (prevNutritionDay.p >= targetP) score += 8;
      else if (prevNutritionDay.p < targetP * 0.65) score -= 6;
      if (prevNutritionDay.waterMl >= 2000) score += 5;
    }

    score = Math.max(32, Math.min(98, Math.round(score)));

    let verdict = 'ЦНС свежая · можно выходить на +2.5% в базе';
    if (score < 58) {
      verdict = peakEntry
        ? `${MUSCLE_LABELS_RU[peakEntry[0]] || peakEntry[0]} под нагрузкой (${peakEntry[1]}%) · лучше сбавить -2.5%`
        : 'Накоплена усталость · работай в спокойном темпе';
    } else if (score < 78) {
      verdict = peakEntry && peakEntry[1] >= 80
        ? `${MUSCLE_LABELS_RU[peakEntry[0]] || peakEntry[0]} загружены на ${peakEntry[1]}% · держи плановый вес`
        : 'Хорошее восстановление · можно работать по плану';
    }

    return { score, verdict };
  }, [workoutSessions, weekMuscleLoad, prevNutritionDay, nutritionLog.bodyweight]);

  const dayTonnage = useMemo(() => {
    let sum = 0;
    for (const s of flatDaySets) {
      if (s.done && s.weightKg && setTags[s.setKey] !== 'warmup') {
        sum += s.weightKg * s.reps;
      }
    }
    return Math.round(sum);
  }, [flatDaySets, setTags]);

  // Post-workout AI Debrief (peak muscle, volume delta, estimated recovery hours)
  const workoutDebrief = useMemo(() => {
    const entries = Object.entries(todayMuscleLoad) as [MuscleGroupId, number][];
    const peak = entries.sort((a, b) => (b[1] || 0) - (a[1] || 0))[0];
    const peakName = peak ? MUSCLE_LABELS_RU[peak[0]] || peak[0] : 'Общая нагрузка';
    const recoveryHours = dayTonnage >= 6500 ? '48–72 ч' : dayTonnage >= 3000 ? '36–48 ч' : '24–36 ч';
    return { peakName, peakPct: peak ? peak[1] : 0, recoveryHours };
  }, [todayMuscleLoad, dayTonnage]);

  const nextPendingSet = useMemo(() => flatDaySets.find((s) => !s.done) || null, [flatDaySets]);
  const completedSetsCount = useMemo(() => flatDaySets.filter((s) => s.done).length, [flatDaySets]);

  // Configure isolated restTimerStore (no 400ms re-renders in App.tsx)
  useEffect(() => {
    restTimerStore.configure({
      hapticsEnabled: iosSettings.hapticsEnabled,
      soundEffectsEnabled: iosSettings.soundEffectsEnabled,
      shortcutsIslandEnabled: iosSettings.shortcutsIslandEnabled,
      shortcutName: iosSettings.shortcutName,
      isNativeApp,
      onPersist: (endTime, total) => {
        setTimerEndTime(endTime);
        setTimerTotal(total);
      },
    });
  }, [isNativeApp, iosSettings]);

  useEffect(() => {
    if (!isNativeApp) return;
    const isResting = Boolean(timerEndTime && timerEndTime > Date.now());
    if (!nextPendingSet && !isResting) {
      void NativeiOSBridge.endLiveActivity();
      return;
    }
    void NativeiOSBridge.syncLiveActivity({
      exerciseName: nextPendingSet ? nextPendingSet.exerciseName : 'Тренировка завершена',
      weightKg: nextPendingSet?.weightKg || 0,
      reps: nextPendingSet?.reps || 0,
      setNumber: nextPendingSet?.setNumber || completedSetsCount,
      completedSets: completedSetsCount,
      totalSets: flatDaySets.length,
      timerEndTimestamp: isResting && timerEndTime ? Math.floor(timerEndTime / 1000) : 0,
      isResting,
    });
  }, [isNativeApp, nextPendingSet, completedSetsCount, flatDaySets.length, timerEndTime]);

  const startTimer = useCallback((sec: number) => {
    restTimerStore.start(sec);
  }, []);

  const stopTimer = useCallback(() => {
    restTimerStore.stop();
  }, []);

  // Physical Shake-to-Start/Stop Rest Timer on iPhone accelerometer
  useEffect(() => {
    if (!iosSettings.shakeTimerEnabled) return;
    return subscribeShakeGesture(() => {
      const st = restTimerStore.getSnapshot();
      NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
      if (st.timerRunning) {
        stopTimer();
        showToast('Таймер отдыха сброшен (Shake)', 2200);
      } else {
        startTimer(180);
        showToast('Отдых 3:00 запущен (Shake)', 2200);
      }
    });
  }, [
    iosSettings.shakeTimerEnabled,
    iosSettings.hapticsEnabled,
    startTimer,
    stopTimer,
    showToast,
  ]);

  useEffect(() => {
    if (nextPendingSet && nextPendingSet.weightKg) {
      setActivePlateTarget({
        weight: nextPendingSet.weightKg,
        barbell: nextPendingSet.barbellWeight,
        title: `${nextPendingSet.exerciseName} · Подход #${nextPendingSet.setNumber} (${nextPendingSet.effectivePct}%)`,
      });
      return;
    }
    for (const it of computedDayItems) {
      const firstWeighted = it.computedBlocks.find((b) => b.weightKg !== null);
      if (firstWeighted && firstWeighted.weightKg !== null) {
        setActivePlateTarget({
          weight: firstWeighted.weightKg,
          barbell: firstWeighted.barbellWeight || 20,
          title: `${it.name} · ${firstWeighted.effectivePct}% × ${firstWeighted.reps} повт.`,
        });
        return;
      }
    }
    setActivePlateTarget(null);
  }, [nextPendingSet, computedDayItems]);

  const triggerSetShockwave = (key: string, willCompleteAll: boolean, weightKg?: number | null) => {
    setRecentBurstSetKey(key);
    setTimeout(() => setRecentBurstSetKey((prev) => (prev === key ? null : prev)), 600);
    if (winterModeLevel === 'full' && (willCompleteAll || (weightKg && weightKg >= 80))) {
      triggerWinterFrostBurst();
    }
    if (willCompleteAll) {
      spawnCelebrationBurst();
      setTimeout(() => setIsWorkoutSummaryOpen(true), 650);
    }
  };

  const handleUndoLastAction = useCallback(() => {
    const ev = popLatestUndoableEvent();
    if (!ev) {
      setUndoBanner('');
      return;
    }
    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
    setUndoBanner('');
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }

    if (ev.type === 'SET_TOGGLED') {
      const p = ev.payload as SetToggledPayload;
      setCompletedSets((prev) => {
        const next = { ...prev };
        for (const k of p.keys) {
          next[k] = Boolean(p.prevStates[k]);
        }
        return next;
      });
      if (p.nextDone) stopTimer();
      showToast('Подход отменён', 2000);
    } else if (ev.type === 'MEAL_ADDED') {
      const p = ev.payload as MealLogPayload;
      setNutritionLog((prev) => ({
        ...prev,
        entries: prev.entries.filter((e) => e.uid !== p.uid),
      }));
      showToast(`Удалено: ${p.name}`, 2000);
    }
  }, [iosSettings.hapticsEnabled, stopTimer, showToast]);

  const getSupersetPartnerSetKey = useCallback(
    (setKey: string): string | null => {
      const match = setKey.match(/^(.*-i(\d+)-b(\d+))-s(\d+)$/);
      if (!match) return null;

      const itemIdx = Number(match[2]);
      const bIdx = Number(match[3]);
      const sIdx = Number(match[4]);

      const currentItem = computedDayItems[itemIdx];
      if (!currentItem) return null;

      const isSupersetText = (txt?: string | null) =>
        Boolean(txt && /суперсет|superset/i.test(txt));

      const currentIsSuperset =
        isSupersetText(currentItem.name) ||
        isSupersetText(currentItem.note);

      if (!currentIsSuperset) return null;

      if (currentItem.computedBlocks.length >= 2) {
        const partnerBIdx = bIdx === 0 ? 1 : bIdx === 1 ? 0 : -1;
        if (partnerBIdx !== -1) {
          const partnerBlock = currentItem.computedBlocks[partnerBIdx];
          if (partnerBlock && sIdx < partnerBlock.sets) {
            return `${partnerBlock.blockKey}-s${sIdx}`;
          }
        }
      }

      const neighborOffsets = [1, -1];
      for (const offset of neighborOffsets) {
        const neighborIdx = itemIdx + offset;
        const neighborItem = computedDayItems[neighborIdx];
        if (!neighborItem) continue;
        const neighborIsSuperset =
          isSupersetText(neighborItem.name) || isSupersetText(neighborItem.note);
        if (!neighborIsSuperset) continue;

        const targetBlock = neighborItem.computedBlocks[0];
        if (targetBlock && sIdx < targetBlock.sets) {
          return `${targetBlock.blockKey}-s${sIdx}`;
        }
      }

      return null;
    },
    [computedDayItems]
  );

  const applySetCompletion = (
    targetSet: PendingSetInfo,
    outcome?: 'easy' | 'solid' | 'hard'
  ) => {
    const partnerKey = getSupersetPartnerSetKey(targetSet.setKey);
    const keysToMark = partnerKey ? [targetSet.setKey, partnerKey] : [targetSet.setKey];
    const newlyCompletedCount = keysToMark.filter((k) => !completedSets[k]).length;
    const willCompleteAll = completedSetsCount + newlyCompletedCount >= flatDaySets.length;

    const prevStates: Record<string, boolean> = {};
    for (const k of keysToMark) prevStates[k] = Boolean(completedSets[k]);
    const ev = appendActionEvent<SetToggledPayload>(
      'SET_TOGGLED',
      targetSet.weightKg ? `${targetSet.exerciseName} · ${targetSet.weightKg} кг` : targetSet.exerciseName,
      {
        keys: keysToMark,
        nextDone: true,
        prevStates,
        weightKg: targetSet.weightKg,
        exerciseName: targetSet.exerciseName,
      }
    );
    broadcastCrdtEvents([ev]);
    showUndoBanner(targetSet.weightKg ? `Засчитано · ${targetSet.weightKg} кг` : 'Подход засчитан');

    NativeiOSBridge.haptic('heavy', iosSettings.hapticsEnabled);
    triggerSetShockwave(targetSet.setKey, willCompleteAll, targetSet.weightKg);

    setCompletedSets((prev) => {
      const next = { ...prev };
      for (const k of keysToMark) next[k] = true;
      return next;
    });

    if (targetSet.isBase) {
      const baseRest = targetSet.effectivePct >= 88 ? 300 : 180;
      if (outcome === 'hard') startTimer(baseRest + 60);
      else if (outcome === 'easy') startTimer(Math.max(90, baseRest - 30));
      else startTimer(baseRest);
    } else {
      startTimer(outcome === 'hard' ? 90 : 60);
    }
  };

  const handleCompleteNextSet = () => {
    if (!nextPendingSet) return;
    applySetCompletion(nextPendingSet);
  };

  const handleCompleteSetWithOutcome = (
    outcome: 'easy' | 'solid' | 'hard',
    _actualReps?: number,
    overrideWeightKg?: number
  ) => {
    if (!nextPendingSet) return;
    const exName = nextPendingSet.exerciseName;
    const hasWeightOverride =
      overrideWeightKg != null &&
      Number.isFinite(overrideWeightKg) &&
      overrideWeightKg > 0 &&
      overrideWeightKg !== nextPendingSet.weightKg;

    const targetSet: PendingSetInfo = hasWeightOverride
      ? { ...nextPendingSet, weightKg: overrideWeightKg }
      : nextPendingSet;

    if (hasWeightOverride) {
      const item = computedDayItems[nextPendingSet.itemIdx];
      const blockMatch = /-b(\d+)-s\d+$/.exec(nextPendingSet.setKey);
      const bIdx = blockMatch ? Number(blockMatch[1]) : 0;
      handleUpdateBlockOverride(
        nextPendingSet.itemIdx,
        bIdx,
        Boolean(item?.isExtra),
        item?.extraId,
        exName,
        { weightKg: overrideWeightKg }
      );
    }

    setProgressionStreaks((prev) => {
      const cur = prev[exName] || 0;
      const nextVal = outcome === 'easy' ? cur + 1 : outcome === 'hard' ? -1 : 0;
      return { ...prev, [exName]: nextVal };
    });
    applySetCompletion(targetSet, outcome);
  };

  const handleCycleSetTag = (setKey: string) => {
    const order: SetTag[] = ['working', 'warmup', 'drop', 'failure'];
    setSetTags((prev) => {
      const cur = prev[setKey] || 'working';
      const next = order[(order.indexOf(cur) + 1) % order.length];
      return { ...prev, [setKey]: next };
    });
  };

  const handleApplyAutoProgression = (exName: string, exId: ExerciseId | null) => {
    if (exId) {
      const ex = exercises.find((e) => e.id === exId);
      if (ex) {
        handleUpdate1RM(exId, ex.oneRepMax + 2.5);
        showToast(`${ex.name}: 1ПМ +2.5 кг`, 2500);
      }
    } else {
      const curMem = weightMemory[exName] || 0;
      setWeightMemory((prev) => ({ ...prev, [exName]: curMem + 2.5 }));
      showToast(`${exName}: рабочий вес +2.5 кг`, 2500);
    }
    setProgressionStreaks((prev) => ({ ...prev, [exName]: 0 }));
  };

  const toggleSet = (setKey: string, isBase: boolean, effectivePct = 0) => {
    NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
    const nextVal = !completedSets[setKey];
    const partnerKey = getSupersetPartnerSetKey(setKey);
    const keysToToggle = partnerKey ? [setKey, partnerKey] : [setKey];
    const matchedSet = flatDaySets.find((s) => s.setKey === setKey);
    const prevStates: Record<string, boolean> = {};
    for (const k of keysToToggle) prevStates[k] = Boolean(completedSets[k]);

    const ev = appendActionEvent<SetToggledPayload>(
      'SET_TOGGLED',
      matchedSet?.weightKg ? `${matchedSet.exerciseName} · ${matchedSet.weightKg} кг` : 'Подход',
      {
        keys: keysToToggle,
        nextDone: nextVal,
        prevStates,
        weightKg: matchedSet?.weightKg ?? null,
        exerciseName: matchedSet?.exerciseName,
      }
    );
    broadcastCrdtEvents([ev]);

    setCompletedSets((prev) => {
      const next = { ...prev };
      for (const k of keysToToggle) next[k] = nextVal;
      return next;
    });

    if (nextVal) {
      const newlyCompletedCount = keysToToggle.filter((k) => !completedSets[k]).length;
      const willCompleteAll = completedSetsCount + newlyCompletedCount >= flatDaySets.length;
      triggerSetShockwave(setKey, willCompleteAll, matchedSet?.weightKg);
      showUndoBanner(matchedSet?.weightKg ? `Подход · ${matchedSet.weightKg} кг` : 'Подход засчитан');
      if (isBase) startTimer(effectivePct >= 88 ? 300 : 180);
      else startTimer(60);
      // Auto-pass turn in One-Bar Co-op mode on set completion
      const coopSnap = coopStore.getSnapshot();
      if (isInLiveRoom && coopSnap.oneBarMode && livePeers.length > 0) {
        const partner = livePeers[coopSnap.activePeerIdx] || livePeers[0];
        if (partner) {
          const now = Date.now();
          coopStore.setTurnOwner(partner.name, now);
          liveRoomRef.current?.passTurn?.(partner.name);
        }
      }
      if (willCompleteAll && isInLiveRoom && livePeers.length > 0) {
        const partner = livePeers[coopSnap.activePeerIdx] || livePeers[0];
        if (partner) {
          coopStore.recordCoopSession(
            coopRoomCode || 'GYM77A',
            partner.name,
            dayTonnage + (partner.tonnageKg || 0)
          );
        }
      }
    }
  };

  voiceCommandHandlerRef.current = (cmd: VoiceCommand) => {
    const speak = (msg: string) => {
      if (iosSettings.soundEffectsEnabled) {
        voiceCoachRef.current?.speak(msg);
      }
    };

    if (cmd.type === 'stop_voice') {
      speak('Голосовой режим выключен');
      voiceCoachRef.current?.stop();
      return;
    }

    if (cmd.type === 'complete_set') {
      if (!nextPendingSet) {
        speak('Все подходы на сегодня уже выполнены');
        return;
      }
      applySetCompletion(nextPendingSet, cmd.outcome);
      const restSec = nextPendingSet.isBase
        ? nextPendingSet.effectivePct >= 88
          ? 300
          : 180
        : 60;
      const restMin = Math.round(restSec / 60);
      speak(`Подход засчитан. Отдых ${restMin} ${restMin === 1 ? 'минута' : 'минуты'}`);
      return;
    }

    if (cmd.type === 'start_timer') {
      startTimer(cmd.seconds);
      speak(`Таймер на ${Math.round(cmd.seconds / 60)} мин запущен`);
      return;
    }

    if (cmd.type === 'stop_timer') {
      stopTimer();
      speak('Таймер остановлен');
      return;
    }

    if (cmd.type === 'check_timer') {
      const snap = restTimerStore.getSnapshot();
      if (!snap.timerRunning || snap.timerSec <= 0) {
        speak('Таймер отдыха сейчас не запущен');
      } else {
        const m = Math.floor(snap.timerSec / 60);
        const s = snap.timerSec % 60;
        speak(`Осталось ${m > 0 ? `${m} мин ` : ''}${s} сек`);
      }
      return;
    }

    if (cmd.type === 'whats_next') {
      if (!nextPendingSet) {
        speak('Тренировка завершена');
      } else if (nextPendingSet.weightKg) {
        speak(
          `${nextPendingSet.exerciseName}. ${nextPendingSet.weightKg} килограмм на ${nextPendingSet.reps} повторений. Подход ${nextPendingSet.setNumber}`
        );
      } else {
        speak(
          `${nextPendingSet.exerciseName}. ${nextPendingSet.reps} повторений. Подход ${nextPendingSet.setNumber}`
        );
      }
      return;
    }

    if (cmd.type === 'readiness') {
      setReadinessShift((r) => {
        const next = Math.max(-10, Math.min(10, r + cmd.delta));
        speak(`Регуляция дня ${next > 0 ? `плюс ${next}` : next} процентов`);
        return next;
      });
    }
  };

  useEffect(() => {
    return () => {
      voiceCoachRef.current?.stop();
    };
  }, []);

  const handleToggleVoiceCoach = () => {
    NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
    if (voiceActive) {
      voiceCoachRef.current?.stop();
      setVoiceLastPhrase('');
      return;
    }
    void import('./services/voiceCoach').then(({ createVoiceCoach, isVoiceSupported }) => {
      if (!isVoiceSupported()) {
        setStorageBanner('Голосовой ввод не поддерживается этим браузером');
        setTimeout(() => setStorageBanner(''), 3500);
        return;
      }
      if (!voiceCoachRef.current) {
        voiceCoachRef.current = createVoiceCoach({
          onCommand: (cmd) => voiceCommandHandlerRef.current(cmd),
          onTranscript: (phrase) => setVoiceLastPhrase(phrase),
          onStateChange: (active) => setVoiceActive(active),
          onError: (msg) => {
            setStorageBanner(msg);
            setTimeout(() => setStorageBanner(''), 4000);
          },
        });
      }
      voiceCoachRef.current.start();
      if (iosSettings.soundEffectsEnabled) {
        voiceCoachRef.current.speak('Голосовой режим включён');
      }
    });
  };

  // --- On-the-fly Workout Editing & Freestyle Handlers ---
  const rememberWeightForName = (name: string, kg: number | null) => {
    if (kg !== null && kg > 0) {
      const k = normalizeExKey(name);
      if (k) {
        setWeightMemory((prev) => ({ ...prev, [k]: kg }));
      }
    }
  };

  const handleUpdateItemOverride = (
    itemIdx: number,
    isExtra: boolean,
    extraId: string | undefined,
    patch: { name?: string; note?: string }
  ) => {
    if (isFreestyleMode && extraId) {
      setFreestyleItems((prev) =>
        prev.map((it) => (it.id === extraId ? { ...it, ...patch } : it))
      );
      return;
    }
    if (isExtra && extraId) {
      setDayOverrides((prev) => {
        const cur = prev[currentDayStorageKey] || {};
        return {
          ...prev,
          [currentDayStorageKey]: {
            ...cur,
            extraItems: (cur.extraItems || []).map((it) =>
              it.id === extraId ? { ...it, ...patch } : it
            ),
          },
        };
      });
      return;
    }
    setDayOverrides((prev) => {
      const cur = prev[currentDayStorageKey] || {};
      const itemsMap = { ...(cur.items || {}) };
      itemsMap[itemIdx] = { ...(itemsMap[itemIdx] || {}), ...patch };
      return {
        ...prev,
        [currentDayStorageKey]: { ...cur, items: itemsMap },
      };
    });
  };

  const handleUpdateBlockOverride = (
    itemIdx: number,
    bIdx: number,
    isExtra: boolean,
    extraId: string | undefined,
    exName: string,
    patch: BlockOverride
  ) => {
    if (patch.weightKg !== undefined) {
      rememberWeightForName(exName, patch.weightKg);
    }
    if (isFreestyleMode && extraId) {
      setFreestyleItems((prev) =>
        prev.map((it) =>
          it.id === extraId
            ? {
                ...it,
                weightKg: patch.weightKg !== undefined ? patch.weightKg : it.weightKg,
                reps: patch.reps !== undefined ? Math.max(1, patch.reps) : it.reps,
                sets: patch.sets !== undefined ? Math.max(1, Math.min(12, patch.sets)) : it.sets,
              }
            : it
        )
      );
      return;
    }
    if (isExtra && extraId) {
      setDayOverrides((prev) => {
        const cur = prev[currentDayStorageKey] || {};
        return {
          ...prev,
          [currentDayStorageKey]: {
            ...cur,
            extraItems: (cur.extraItems || []).map((it) =>
              it.id === extraId
                ? {
                    ...it,
                    weightKg: patch.weightKg !== undefined ? patch.weightKg : it.weightKg,
                    reps: patch.reps !== undefined ? Math.max(1, patch.reps) : it.reps,
                    sets: patch.sets !== undefined ? Math.max(1, Math.min(12, patch.sets)) : it.sets,
                  }
                : it
            ),
          },
        };
      });
      return;
    }
    setDayOverrides((prev) => {
      const cur = prev[currentDayStorageKey] || {};
      const itemsMap = { ...(cur.items || {}) };
      const itemOv = { ...(itemsMap[itemIdx] || {}) };
      const blocksMap = { ...(itemOv.blocks || {}) };
      const curBlock = blocksMap[bIdx] || {};
      blocksMap[bIdx] = {
        ...curBlock,
        ...patch,
        sets: patch.sets !== undefined ? Math.max(1, Math.min(12, patch.sets)) : curBlock.sets,
        reps: patch.reps !== undefined ? Math.max(1, patch.reps) : curBlock.reps,
      };
      itemOv.blocks = blocksMap;
      itemsMap[itemIdx] = itemOv;
      return {
        ...prev,
        [currentDayStorageKey]: { ...cur, items: itemsMap },
      };
    });
  };

  const handleAdjustIslandWeight = (set: PendingSetInfo, deltaKg: number) => {
    if (set.weightKg == null) return;
    const item = computedDayItems[set.itemIdx];
    const blockMatch = /-b(\d+)-s\d+$/.exec(set.setKey);
    const bIdx = blockMatch ? Number(blockMatch[1]) : 0;
    const minW = Math.max(set.barbellWeight || 20, 2.5);
    const nextW = Math.max(minW, Math.round((set.weightKg + deltaKg) / 2.5) * 2.5);
    handleUpdateBlockOverride(
      set.itemIdx,
      bIdx,
      Boolean(item?.isExtra),
      item?.extraId,
      set.exerciseName,
      { weightKg: nextW }
    );
  };

  const handleAdjustIslandReps = (set: PendingSetInfo, deltaReps: number) => {
    const item = computedDayItems[set.itemIdx];
    const blockMatch = /-b(\d+)-s\d+$/.exec(set.setKey);
    const bIdx = blockMatch ? Number(blockMatch[1]) : 0;
    const nextReps = Math.max(1, set.reps + deltaReps);
    handleUpdateBlockOverride(
      set.itemIdx,
      bIdx,
      Boolean(item?.isExtra),
      item?.extraId,
      set.exerciseName,
      { reps: nextReps }
    );
  };

  const handleResetDayOverrides = () => {
    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
    setDayOverrides((prev) => {
      const next = { ...prev };
      delete next[currentDayStorageKey];
      return next;
    });
    setEditingItemIdx(null);
  };

  const handleAddExtraExerciseToday = () => {
    const clean = extraExName.trim();
    if (!clean) return;
    NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
    const parsedW = parseNumericDraft(extraExWeight);
    const weightVal = parsedW !== null && parsedW > 0 ? parsedW : null;
    rememberWeightForName(clean, weightVal);
    const newItem: ExtraWorkoutItem = {
      id: `extra-${Date.now()}`,
      name: clean,
      weightKg: weightVal,
      reps: Math.max(1, extraExReps),
      sets: Math.max(1, Math.min(12, extraExSets)),
    };
    setDayOverrides((prev) => {
      const cur = prev[currentDayStorageKey] || {};
      return {
        ...prev,
        [currentDayStorageKey]: {
          ...cur,
          extraItems: [...(cur.extraItems || []), newItem],
        },
      };
    });
    setExtraExName('');
    setExtraExWeight('');
    setExtraExReps(10);
    setExtraExSets(3);
    setIsAddingExtraEx(false);
  };

  const handleRemoveExtraExercise = (extraId: string) => {
    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
    if (isFreestyleMode) {
      setFreestyleItems((prev) => prev.filter((it) => it.id !== extraId));
      setEditingItemIdx(null);
      return;
    }
    setDayOverrides((prev) => {
      const cur = prev[currentDayStorageKey] || {};
      return {
        ...prev,
        [currentDayStorageKey]: {
          ...cur,
          extraItems: (cur.extraItems || []).filter((it) => it.id !== extraId),
        },
      };
    });
    setEditingItemIdx(null);
  };

  const handleAddFreestyleExercise = (presetName?: string) => {
    const clean = (presetName || fsName).trim();
    if (!clean) return;
    NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
    const parsedW = parseNumericDraft(fsWeight);
    const memW = weightMemory[normalizeExKey(clean)] ?? null;
    const weightVal = parsedW !== null && parsedW > 0 ? parsedW : presetName ? memW : null;
    rememberWeightForName(clean, weightVal);
    const newItem: ExtraWorkoutItem = {
      id: `fs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: clean,
      weightKg: weightVal,
      reps: Math.max(1, fsReps),
      sets: Math.max(1, Math.min(12, fsSets)),
    };
    setFreestyleItems((prev) => [...prev, newItem]);
    if (!presetName) {
      setFsName('');
      setFsWeight('');
    }
  };

  const handleSaveFreestyleAsProgram = () => {
    if (freestyleItems.length === 0) return;
    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
    setPromptDialog({
      title: 'Сохранить как программу',
      placeholder: 'Название тренировки',
      value: `Свободная · ${new Date().toLocaleDateString('ru-RU')}`,
      confirmLabel: 'Сохранить',
      onSubmit: async (rawTitle: string) => {
        const cleanTitle = rawTitle.trim();
        if (!cleanTitle) return;
        setPromptDialog(null);
        const id = `prog-fs-${Date.now()}`;
        const newProg: TrainingProgram = {
          id,
          title: cleanTitle,
          badge: 'FREE',
          description: `Свободный шаблон · ${freestyleItems.length} упр.`,
          isBuiltIn: false,
          weeks: [
            {
              week: 1,
              title: 'Свободный цикл',
              days: [
                {
                  day: 'День 1',
                  title: cleanTitle,
                  items: freestyleItems.map((fi) => ({
                    name: fi.name,
                    exId: null,
                    blocks: [{ pct: 0, reps: fi.reps, sets: fi.sets }],
                    isBase: false,
                    note: fi.weightKg ? `Ориентир: ${fi.weightKg} кг` : fi.note || '',
                  })),
                },
              ],
            },
          ],
        };
        await createSafetySnapshot(`Сохранение свободной «${cleanTitle}»`, buildCurrentPayload());
        setPrograms((prev) => [...prev, newProg]);
        setProgramPositions((prev) => ({ ...prev, [id]: { week: 1, dayIdx: 0 } }));
        setActiveProgramId(id);
        setIsFreestyleMode(false);
        setIsFreestyleBuilderOpen(false);
        setSnapshots(await listSafetySnapshots());
        showToast(`Программа «${cleanTitle}» сохранена ✓`);
        NativeiOSBridge.haptic('heavy', iosSettings.hapticsEnabled);
      },
    });
  };

  const openHudRecorder = (custom?: Partial<HudTelemetryTarget>) => {
    NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
    setHudVideoTarget({
      exerciseName: custom?.exerciseName || nextPendingSet?.exerciseName || computedDayItems[0]?.name || 'Тренировка',
      weightKg: custom?.weightKg !== undefined ? custom.weightKg : nextPendingSet?.weightKg ?? null,
      reps: custom?.reps || nextPendingSet?.reps || 1,
      setNumber: custom?.setNumber || nextPendingSet?.setNumber || 1,
      effectivePct: custom?.effectivePct ?? nextPendingSet?.effectivePct ?? 0,
      programTitle: isFreestyleMode ? 'FREESTYLE' : activeProgram.title,
    });
  };

  const handleUpdate1RM = (id: ExerciseId, newVal: string | number) => {
    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
    const num = typeof newVal === 'number' ? newVal : parseNumericDraft(newVal) ?? 0;
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.id !== id) return ex;
        const cleanVal = Number.isNaN(num) ? 0 : num;
        const today = new Date().toISOString().slice(0, 10);
        const updatedHistory = [...(ex.history || [])];
        if (cleanVal > 0) {
          const last = updatedHistory[updatedHistory.length - 1];
          if (last && last.date === today) last.weight = cleanVal;
          else updatedHistory.push({ date: today, weight: cleanVal });
        }
        return { ...ex, oneRepMax: cleanVal, history: updatedHistory };
      })
    );
  };

  // IRON CORE 8.0: CRDT cross-tab sync + background Worker ACWR fatigue model
  useEffect(() => initCrdtEventSync(), []);

  useEffect(() => {
    if (!isHydrated) return;
    let alive = true;
    void import('./services/backgroundWorker').then(({ computeAcwrInWorker }) =>
      computeAcwrInWorker(workoutSessions, dayTonnage).then((report) => {
        if (alive) setAcwrReport(report);
      })
    );
    return () => {
      alive = false;
    };
  }, [isHydrated, workoutSessions, dayTonnage]);

  const ghostPacer = useMemo(
    () =>
      computeGhostPacer(
        workoutSessions,
        activeProgram.id,
        dayObj.title,
        dayTonnage,
        completedSetsCount,
        flatDaySets.length
      ),
    [workoutSessions, activeProgram.id, dayObj.title, dayTonnage, completedSetsCount, flatDaySets.length]
  );

  const prevSessionTonnage = useMemo(() => {
    const today = getTodayDateKey();
    const prev = workoutSessions.find((s) => s.date !== today && s.tonnageKg > 0);
    return prev ? prev.tonnageKg : null;
  }, [workoutSessions]);

  const tonnageDelta = useMemo(() => {
    if (!prevSessionTonnage || dayTonnage <= 0) return null;
    const diff = dayTonnage - prevSessionTonnage;
    const pct = Math.round((diff / prevSessionTonnage) * 100);
    return { diff, pct };
  }, [dayTonnage, prevSessionTonnage]);

  const sessionPrHit = useMemo(() => {
    for (const item of computedDayItems) {
      if (!item.isBase || !item.oneRepMax) continue;
      for (const b of item.computedBlocks) {
        if (!b.weightKg || b.weightKg <= 0) continue;
        const anyDone = Array.from({ length: b.sets }).some((_, sIdx) =>
          Boolean(completedSets[`${b.blockKey}-s${sIdx}`])
        );
        if (anyDone) {
          const est = calculateE1RM(b.weightKg, b.reps);
          if (est > item.oneRepMax + 0.5) {
            return { name: item.name, est1RM: est, prev1RM: item.oneRepMax };
          }
        }
      }
    }
    return null;
  }, [computedDayItems, completedSets]);

  const toggleFavoriteRecipe = (id: string) => {
    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
    setFavoriteRecipes((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const filteredRecipes = useMemo(() => {
    if (activeTab !== 'fridge' && activeTab !== 'recipes') return [];
    let list = [...mealTemplates];
    if (recipeCategory === 'Избранное') {
      list = list.filter((m) => favoriteRecipes.includes(m.id));
    } else if (recipeCategory !== 'Все') {
      list = list.filter((m) => m.category === recipeCategory);
    }

    const q = recipeSearch.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.ingredients.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q)
      );
    }

    if (recipeSort === 'protein') {
      list.sort((a, b) => b.p - a.p);
    } else if (recipeSort === 'light') {
      list = list.filter((m) => m.kcal <= 420).sort((a, b) => a.kcal - b.kcal);
    } else if (recipeSort === 'video') {
      list = list.filter((m) => Boolean(m.video));
    } else {
      list.sort((a, b) => {
        const aFav = favoriteRecipes.includes(a.id) ? 1 : 0;
        const bFav = favoriteRecipes.includes(b.id) ? 1 : 0;
        return bFav - aFav;
      });
    }
    return list;
  }, [activeTab, mealTemplates, recipeCategory, favoriteRecipes, recipeSearch, recipeSort]);

  const handleAddQuickMeal = (payload: CustomQuickMealPayload) => {
    const name = payload.name.trim();
    const kcal = Math.round(payload.kcal) || 0;
    const p = Math.round(Math.max(0, payload.p)) || 0;
    const f = Math.round(Math.max(0, payload.f)) || 0;
    const c = Math.round(Math.max(0, payload.c)) || 0;
    const slot = payload.slot;
    if (!name || kcal <= 0) return;

    NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
    const uid = Date.now() + Math.random();
    const entry: MealTemplate = {
      id: `quick-${Date.now()}`,
      category: slot,
      name,
      kcal,
      p,
      f,
      c,
      portionNote: 'Быстрая запись',
      video: '',
      ingredients: '',
      steps: '',
      uid,
    };
    appendActionEvent<MealLogPayload>('MEAL_ADDED', `${name} · ${kcal} ккал`, {
      uid,
      name,
      kcal,
    });
    showUndoBanner(`+${name} (${kcal} ккал)`);
    setNutritionLog((prev) => ({ ...prev, entries: [...prev.entries, entry] }));
    showToast(`Добавлено в ${slot.toLowerCase()}: ${name} (${kcal} ккал)`, 2500);
  };

  const handleSaveCustomRecipe = () => {
    const cleanName = customRecName.trim();
    if (!cleanName) return;
    NativeiOSBridge.haptic('heavy', iosSettings.hapticsEnabled);
    const newRec: MealTemplate = {
      id: `custom-${Date.now()}`,
      category: customRecCat,
      name: cleanName,
      kcal: Math.round(parseNumericDraft(customRecKcal) ?? 0),
      p: Math.round(parseNumericDraft(customRecP) ?? 0),
      f: Math.round(parseNumericDraft(customRecF) ?? 0),
      c: Math.round(parseNumericDraft(customRecC) ?? 0),
      portionNote: 'Свой рецепт',
      video: '',
      ingredients: customRecIng.trim() || 'Ингредиенты не указаны',
      steps: customRecSteps.trim() || 'Приготовить по вкусу.',
    };
    setMealTemplates((prev) => [newRec, ...prev]);
    setFavoriteRecipes((prev) => (prev.includes(newRec.id) ? prev : [newRec.id, ...prev]));
    setCustomRecName('');
    setCustomRecIng('');
    setCustomRecSteps('');
    setIsAddRecipeSheetOpen(false);
    showToast(`Рецепт «${cleanName}» сохранён ✓`);
  };

  const fridgeMatchedRecipes = useMemo(() => {
    if ((activeTab !== 'fridge' && activeTab !== 'recipes') || selectedFridgeItems.length === 0) return [];
    const activeKeywords = FRIDGE_PRODUCTS.filter((p) => selectedFridgeItems.includes(p.id)).flatMap((p) => p.keywords);
    return mealTemplates
      .map((meal) => {
        const text = `${meal.name} ${meal.ingredients}`.toLowerCase();
        let hits = 0;
        for (const kw of activeKeywords) {
          if (text.includes(kw)) hits++;
        }
        return { ...meal, hits };
      })
      .filter((m) => m.hits > 0)
      .sort((a, b) => b.hits - a.hits || b.p - a.p);
  }, [activeTab, mealTemplates, selectedFridgeItems]);

  const toggleFridgeItem = (id: string) => {
    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
    setSelectedFridgeItems((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const addMealToLog = (meal: MealTemplate, scale = 1, targetSlot?: MealSlot) => {
    NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
    const uid = Date.now() + Math.random();
    const scaledName = scale === 1 ? meal.name : `${meal.name} (${scale}×)`;
    const scaledKcal = Math.round(meal.kcal * scale);
    const scaledMeal: MealTemplate = {
      ...meal,
      category: targetSlot || meal.category,
      name: scaledName,
      kcal: scaledKcal,
      p: Math.round(meal.p * scale),
      f: Math.round(meal.f * scale),
      c: Math.round(meal.c * scale),
      uid,
    };
    appendActionEvent<MealLogPayload>('MEAL_ADDED', `${scaledName} · ${scaledKcal} ккал`, {
      uid,
      name: scaledName,
      kcal: scaledKcal,
    });
    showUndoBanner(`+${scaledName} (${scaledKcal} ккал)`);
    setNutritionLog((prev) => ({
      ...prev,
      entries: [...prev.entries, scaledMeal],
    }));
  };

  const addRecipeIngredientsToShoppingList = (meal: MealTemplate) => {
    NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
    const parts = meal.ingredients
      .split(',')
      .map((s) => s.trim().replace(/\.$/, ''))
      .filter(Boolean);
    setShoppingList((prev) => {
      const existingLower = new Set(prev.map((it) => it.text.toLowerCase()));
      const additions: ShoppingItem[] = [];
      for (const p of parts) {
        if (!existingLower.has(p.toLowerCase())) {
          additions.push({
            id: `shop-${Date.now()}-${Math.random()}`,
            text: p,
            recipeName: meal.name,
            done: false,
          });
        }
      }
      return [...additions, ...prev];
    });
    setStorageBanner(`Ингредиенты добавлены в список покупок ✓`);
    setTimeout(() => setStorageBanner(''), 3000);
  };

  const handleAddManualShoppingItem = () => {
    const clean = newShoppingInput.trim();
    if (!clean) return;
    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
    setShoppingList((prev) => [
      { id: `shop-${Date.now()}`, text: clean, done: false },
      ...prev,
    ]);
    setNewShoppingInput('');
  };

  const toggleIngredientCheck = (recipeId: string, idx: number) => {
    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
    const k = `${recipeId}-${idx}`;
    setCheckedIngredients((prev) => ({ ...prev, [k]: !prev[k] }));
  };

  const nutritionTotals = useMemo(() => {
    return nutritionLog.entries.reduce(
      (acc, m) => ({
        kcal: acc.kcal + (Number(m.kcal) || 0),
        p: acc.p + (Number(m.p) || 0),
        f: acc.f + (Number(m.f) || 0),
        c: acc.c + (Number(m.c) || 0),
      }),
      { kcal: 0, p: 0, f: 0, c: 0 }
    );
  }, [nutritionLog.entries]);

  const tonnageBonusKcal =
    nutritionLog.dayType === 'workout' && dayTonnage > 0
      ? Math.min(450, Math.round(dayTonnage / 25 / 10) * 10)
      : 0;
  const seasonDeltaKcal = seasonPhase === 'bulk' ? 250 : seasonPhase === 'cut' ? -350 : 0;
  const targetKcal = Math.max(1500, (nutritionLog.dayType === 'workout' ? 3000 : 2500) + seasonDeltaKcal + tonnageBonusKcal);

  // Auto-persist daily workout session with muscle workload breakdown (IndexedDB v3 + optional Cloud)
  useEffect(() => {
    if (!isHydrated || completedSetsCount === 0) return;
    const timer = window.setTimeout(() => {
      const today = getTodayDateKey();
      const loggedExercises = computedDayItems
        .map((item) => {
          const doneSets = item.computedBlocks.flatMap((b) =>
            Array.from({ length: b.sets })
              .map((_, sIdx) => ({ key: `${b.blockKey}-s${sIdx}`, weightKg: b.weightKg, reps: b.reps }))
              .filter((s) => Boolean(completedSets[s.key]))
              .map(({ weightKg, reps }) => ({ weightKg, reps }))
          );
          return { name: item.name, sets: doneSets };
        })
        .filter((e) => e.sets.length > 0);

      const sessionRecord = {
        id: `${today}-${isFreestyleMode ? 'freestyle' : activeProgram.id}-w${weekObj.week}-d${selectedDayIdx}`,
        date: today,
        programId: isFreestyleMode ? 'freestyle' : activeProgram.id,
        programTitle: isFreestyleMode ? 'Свободная тренировка' : activeProgram.title,
        week: weekObj.week,
        dayTitle: isFreestyleMode ? 'Свободный зал' : dayObj.title,
        tonnageKg: dayTonnage,
        completedSets: completedSetsCount,
        totalSets: flatDaySets.length,
        exercises: loggedExercises,
        muscleLoad: computeMuscleLoad(loggedExercises),
        updatedAt: new Date().toISOString(),
      };
      void saveWorkoutSession(sessionRecord);
      setWorkoutSessions((prev) => {
        const filtered = prev.filter((x) => x.id !== sessionRecord.id);
        return [sessionRecord, ...filtered].sort((a, b) => b.date.localeCompare(a.date));
      });
      if (isCloudConfigured()) {
        setCloudSyncStatus('syncing');
        void syncWorkoutSessionReliable(sessionRecord)
          .then(() => setCloudSyncStatus(navigator.onLine ? 'saved' : 'offline'))
          .catch(() => setCloudSyncStatus('error'));
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [
    isHydrated,
    completedSetsCount,
    completedSets,
    computedDayItems,
    isFreestyleMode,
    activeProgram.id,
    activeProgram.title,
    weekObj.week,
    selectedDayIdx,
    dayObj.title,
    dayTonnage,
    flatDaySets.length,
  ]);

  // Auto-persist daily nutrition log into IndexedDB v3 (+ optional Cloud)
  useEffect(() => {
    if (!isHydrated) return;
    const timer = window.setTimeout(() => {
      const today = getTodayDateKey();
      const dayRecord = {
        date: today,
        bodyweight: nutritionLog.bodyweight,
        dayType: nutritionLog.dayType,
        kcal: Math.round(nutritionTotals.kcal),
        p: Math.round(nutritionTotals.p),
        f: Math.round(nutritionTotals.f),
        c: Math.round(nutritionTotals.c),
        waterMl,
        entries: nutritionLog.entries,
        updatedAt: new Date().toISOString(),
      };
      void saveNutritionDay(dayRecord);
      setNutritionDays((prev) => {
        const filtered = prev.filter((d) => d.date !== dayRecord.date);
        return [dayRecord, ...filtered].sort((a, b) => b.date.localeCompare(a.date));
      });
      if (isCloudConfigured()) {
        setCloudSyncStatus('syncing');
        void syncNutritionDayReliable(dayRecord)
          .then(() => setCloudSyncStatus(navigator.onLine ? 'saved' : 'offline'))
          .catch(() => setCloudSyncStatus('error'));
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [isHydrated, nutritionLog, nutritionTotals, waterMl]);
  const targetProtein = Math.round((nutritionLog.bodyweight || 78) * 2.0);

  const sbdTotal = useMemo(() => {
    const s = exercises.find((e) => e.id === 'squat')?.oneRepMax || 0;
    const b = exercises.find((e) => e.id === 'bench')?.oneRepMax || 0;
    const d = exercises.find((e) => e.id === 'deadlift')?.oneRepMax || 0;
    return Number((s + b + d).toFixed(1));
  }, [exercises]);

  const dotsScore = useMemo(
    () =>
      userProfile.gender === 'female'
        ? calculateFemaleDOTS(sbdTotal, nutritionLog.bodyweight)
        : calculateDOTS(sbdTotal, nutritionLog.bodyweight),
    [sbdTotal, nutritionLog.bodyweight, userProfile.gender]
  );

  
  const handleFoodPhotoUpload = async (file?: File) => {
    if (!file) return;
    setAiFoodLoading(true);
    setStorageBanner('Определяем КБЖУ по фото...');
    const { analyzeFoodPhotoAI } = await import('./services/aiVision');
    const res = await analyzeFoodPhotoAI(file);
    setAiFoodLoading(false);
    if (res.error || !res.meal) {
      setStorageBanner(res.error || 'Не удалось распознать блюдо');
      setTimeout(() => setStorageBanner(''), 4500);
      return;
    }
    setStorageBanner('');
    setAiBaseMeal(res.meal);
    setAiPortionScale(1);
    setPendingAiMeal(res.meal);
    NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
  };

  const handleProgramPhotoUpload = async (file?: File) => {
    if (!file) return;
    setPdfImportStatus('Читаем программу с фото...');
    const { analyzeProgramPhotoAI } = await import('./services/aiVision');
    const res = await analyzeProgramPhotoAI(file);
    if (res.error || !res.text) {
      setPdfImportStatus(res.error || 'Не удалось распознать фото');
      return;
    }
    setNewProgRawText(res.text);
    setPdfImportStatus('Программа распознана с фото ✓');
    NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
  };

  const buildMyCoopBlocks = (): CoopExerciseSnapshot[] => {
    const map = new Map<string, CoopExerciseSnapshot>();
    flatDaySets.forEach((s) => {
      let entry = map.get(s.exerciseName);
      if (!entry) {
        entry = { name: s.exerciseName, sets: [] };
        map.set(s.exerciseName, entry);
      }
      entry.sets.push({
        weightKg: s.weightKg ?? null,
        reps: s.reps || 0,
        done: Boolean(s.done),
        rpe: null,
      });
    });
    return Array.from(map.values()).slice(0, 16);
  };

  const buildMyCoopState = (overrideTurnOwner?: string | null, overrideTurnAt?: number): LiveGymPeerState => {
    const allDone = flatDaySets.length > 0 && completedSetsCount >= flatDaySets.length;
    const timerSnap = restTimerStore.getSnapshot();
    const isResting = Boolean(timerSnap.timerEndTime && timerSnap.timerEndTime > Date.now());
    const restEndsAt = isResting ? timerSnap.timerEndTime : null;
    const status: 'working' | 'resting' | 'done' = allDone ? 'done' : isResting ? 'resting' : 'working';
    const snap = coopStore.getSnapshot();
    const curTurnOwner = overrideTurnOwner !== undefined ? overrideTurnOwner : snap.turnOwner;
    const curTurnAt = overrideTurnAt !== undefined ? overrideTurnAt : snap.turnUpdatedAt;
    const intensityPct =
      nextPendingSet && nextPendingSet.effectivePct > 0
        ? Math.round(nextPendingSet.effectivePct)
        : undefined;
    return {
      name: userProfile.name.trim() || 'Атлет',
      exercise: nextPendingSet?.exerciseName || (allDone ? 'Тренировка завершена' : 'Отдых'),
      weightKg: nextPendingSet?.weightKg ?? null,
      reps: nextPendingSet?.reps || 0,
      completedSets: completedSetsCount,
      totalSets: flatDaySets.length,
      tonnageKg: dayTonnage,
      status,
      restEndsAt,
      roomMode: snap.roomMode,
      oneBarMode: snap.oneBarMode,
      turnOwner: curTurnOwner,
      turnUpdatedAt: curTurnAt,
      dotsScore,
      intensityPct,
      todayMuscleLoad: todayMuscleLoad as Record<string, number>,
      dayTitle: dayObj?.title,
      programName: activeProgram?.title,
      prBanner: coopPrBanner,
      workoutBlocks: buildMyCoopBlocks(),
      updatedAt: Date.now(),
    };
  };

  const handlePassCoopTurn = (toName: string) => {
    const now = Date.now();
    coopStore.setTurnOwner(toName, now);
    liveRoomRef.current?.passTurn?.(toName);
    showToast(`Штанга передана: ${toName}`, 2400);
  };

  const handleToggleLiveRoom = () => {
    if (isInLiveRoom) {
      liveRoomRef.current?.leave();
      liveRoomRef.current = null;
      setIsInLiveRoom(false);
      setLivePeers([]);
      setCoopPrBanner(null);
      coopStore.reset();
      setCloudStatus('Отключено от Live-комнаты.');
      return;
    }
    const roomCode = normalizeRoomOrSyncCode(coopRoomCode, 6, 32) || 'GYM77A';
    const room = joinLiveGymRoom(
      roomCode,
      buildMyCoopState(),
      (peers) => {
        setLivePeers(peers);
        coopStore.setPeers(peers);
      },
      (reaction: LiveGymReaction) => {
        NativeiOSBridge.haptic('heavy', iosSettings.hapticsEnabled);
        const text = reaction.label || 'Мощно!';
        const icon = resolveCoopNudgeIcon(reaction.emoji, text);
        const nudgeAt = reaction.at || Date.now();
        const pos = iosSettings.coopNudgePosition || 'dock';
        const durationMs = pos === 'center' ? 2500 : pos === 'island' ? 3500 : 4500;
        coopStore.setLastNudge({ from: reaction.from, label: text, icon, at: nudgeAt });
        window.setTimeout(() => {
          if (coopStore.getSnapshot().lastNudge?.at === nudgeAt) {
            coopStore.setLastNudge(null);
          }
        }, durationMs);
      },
      (turn) => {
        coopStore.setTurnOwner(turn.to, turn.at);
        NativeiOSBridge.haptic('heavy', iosSettings.hapticsEnabled);
        showToast(`Штанга свободна — очередь: ${turn.to}`, 3500);
      }
    );
    if (!room) {
      setCloudStatus('Добавь VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY в Vercel.');
      return;
    }
    liveRoomRef.current = room;
    setIsInLiveRoom(true);
    coopStore.setConnection(true, roomCode);
    setCloudStatus(`В комнате «${roomCode}» в реальном времени ✓`);
  };

  // Keep Co-op Live Room state synced on every set/weight/exercise change
  useEffect(() => {
    if (!isCloudSheetOpen || !isCloudConfigured()) return;
    void (async () => {
      await ensureCloudAuthSession();
      const info = await getCloudAccountInfo();
      setCloudAccount(info);
    })();
  }, [isCloudSheetOpen]);

  useEffect(() => {
    if (!isInLiveRoom || !liveRoomRef.current) return;
    liveRoomRef.current.updateMyState(buildMyCoopState());
  }, [
    isInLiveRoom,
    userProfile.name,
    nextPendingSet?.exerciseName,
    nextPendingSet?.weightKg,
    nextPendingSet?.reps,
    completedSetsCount,
    flatDaySets.length,
    dayTonnage,
    coopRoomMode,
    coopOneBarMode,
    coopTurnOwner,
    coopPrBanner,
  ]);

  const prevAllSetsDoneRef = useRef<boolean>(false);
  useEffect(() => {
    const allDone = flatDaySets.length > 0 && completedSetsCount === flatDaySets.length;
    const dayKey = `${currentDayStorageKey}-${flatDaySets.length}`;
    if (isHydrated && allDone && !prevAllSetsDoneRef.current && summaryShownKeyRef.current !== dayKey) {
      summaryShownKeyRef.current = dayKey;
      const t = window.setTimeout(() => setIsSummaryOpen(true), 650);
      prevAllSetsDoneRef.current = allDone;
      return () => window.clearTimeout(t);
    }
    prevAllSetsDoneRef.current = allDone;
  }, [isHydrated, completedSetsCount, flatDaySets.length, currentDayStorageKey]);

  const handleShareWorkout = async () => {
    NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
    const titleText = isFreestyleMode ? 'Свободная тренировка' : `${activeProgram.title} · ${dayObj.title}`;

    try {
      const { generateWorkoutSummaryBlob } = await import('./utils/workoutSummaryCard');
      const blob = await generateWorkoutSummaryBlob({
        titleText,
        visualTheme,
        accentPreset,
        dayTonnage,
        completedSetsCount,
        flatDaySets,
        computedDayItems,
      });
      if (blob) {
        const file = new File([blob], `ironcore_summary_${Date.now()}.png`, { type: 'image/png' });
        if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({
              files: [file],
              title: `IRON CORE · ${titleText}`,
              text: `Тоннаж: ${dayTonnage} кг (${completedSetsCount}/${flatDaySets.length} подх.)`,
            });
            showToast('Карточка итогов отправлена ✓');
            return;
          } catch {}
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        showToast('PNG-карточка итогов сохранена ✓');
        return;
      }
    } catch {}

    const lines = [
      `IRON CORE // ${titleText}`,
      `Тоннаж: ${dayTonnage} кг (${completedSetsCount}/${flatDaySets.length} подх.)`,
      ...computedDayItems.map((it, i) => {
        const desc = it.computedBlocks
          .map((b) => (b.weightKg ? `${b.weightKg}кг×${b.reps}×${b.sets}` : `${b.reps}×${b.sets}`))
          .join(', ');
        return `${i + 1}. ${it.name}: ${desc}`;
      }),
    ].join('\n');
    await NativeiOSBridge.shareText(`IRON CORE · ${titleText}`, lines);
  };

  const handleExportBackup = () => {
    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
    const payload = buildCurrentPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ironcore_full_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenCycleReport = useCallback(() => {
    const tel = computeRealRestTelemetrySec();
    void import('./utils/cycleReportExport').then(({ openPrintableCycleReport }) => {
      openPrintableCycleReport({
        athleteName: userProfile.name,
        bodyweightKg: nutritionLog.bodyweight,
        sbdTotal,
        dotsScore,
        exercises,
        workoutSessions,
        nutritionDays,
        acwr: telemetry80Store.getSnapshot().acwr,
        avgRestSec: tel.avgRestSec,
      });
    });
  }, [userProfile.name, nutritionLog.bodyweight, sbdTotal, dotsScore, exercises, workoutSessions, nutritionDays]);

  const handleExportCycleCsv = useCallback(() => {
    void Promise.all([
      import('./services/backgroundWorker').then((m) => m.buildCycleCsvInWorker(workoutSessions, nutritionDays)),
      import('./utils/cycleReportExport'),
    ]).then(([csv, { downloadTextFile }]) => {
      downloadTextFile(
        csv,
        `ironcore_cycle_${new Date().toISOString().slice(0, 10)}.csv`,
        'text/csv;charset=utf-8'
      );
      NativeiOSBridge.haptic('success', iosSettings.hapticsEnabled);
      showToast('CSV-архив цикла скачан ✓', 2500);
    });
  }, [workoutSessions, nutritionDays, iosSettings.hapticsEnabled, showToast]);

  const handleExportEncryptedBackup = () => {
    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
    setPromptDialog({
      title: 'Зашифрованный бэкап (AES-256)',
      placeholder: 'Придумай пароль (минимум 8 символов)',
      value: '',
      confirmLabel: 'Зашифровать',
      onSubmit: (passphrase: string) => {
        const secret = passphrase.trim();
        if (secret.length < 8) {
          showToast('Пароль должен быть не короче 8 символов', 3500);
          return;
        }
        setPromptDialog(null);
        void (async () => {
          try {
            const payload = buildCurrentPayload();
            const { encryptBackupInWorker } = await import('./services/backgroundWorker');
            const envelope = await encryptBackupInWorker(payload, secret);
            const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `ironcore_encrypted_backup_${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            URL.revokeObjectURL(url);
            NativeiOSBridge.haptic('success', iosSettings.hapticsEnabled);
            showToast('Зашифрованный бэкап (AES-256-GCM) сохранён ✓', 3500);
          } catch {
            showToast('Ошибка шифрования бэкапа', 3500);
          }
        })();
      },
    });
  };

  const applyBackupPayload = async (rawIncoming: Partial<FullBackupPayload>, reason: string) => {
    const data = sanitizeBackupPayload(rawIncoming, syncCode);
    await createSafetySnapshot(reason, buildCurrentPayload());
    if (data.programs) setPrograms(await mergeBuiltInPrograms(data.programs));
    if (data.activeProgramId) setActiveProgramId(data.activeProgramId);
    if (data.programPositions) setProgramPositions(data.programPositions);
    if (data.exercises) setExercises(data.exercises);
    if (data.completedSets) setCompletedSets(data.completedSets);
    if (data.mealTemplates) setMealTemplates(restoreBuiltInMealVideos(data.mealTemplates));
    if (data.nutritionLog) setNutritionLog(data.nutritionLog);
    if (data.shoppingList) setShoppingList(data.shoppingList);
    if (data.iosSettings) setIosSettings((prev) => ({ ...prev, ...data.iosSettings }));
    if (data.dayOverrides && typeof data.dayOverrides === 'object') {
      setDayOverrides(data.dayOverrides as Record<string, DayOverride>);
    }
    if (data.weightMemory && typeof data.weightMemory === 'object') {
      setWeightMemory(data.weightMemory);
    }
    if (Array.isArray(data.freestyleItems)) {
      setFreestyleItems(data.freestyleItems as ExtraWorkoutItem[]);
    }
    if (typeof data.isFreestyleMode === 'boolean') setIsFreestyleMode(data.isFreestyleMode);
    if (data.userProfile && typeof data.userProfile === 'object') {
      const prof = data.userProfile as UserProfile;
      setUserProfile(prof);
      if (prof.syncCode) setSyncCode(prof.syncCode);
    }
    if (Array.isArray(data.favoriteRecipes)) setFavoriteRecipes(data.favoriteRecipes);
    if (typeof data.waterMl === 'number') setWaterMl(data.waterMl);
    if (data.supplementsDone && typeof data.supplementsDone === 'object') {
      setSupplementsDone(data.supplementsDone);
    }
    if (data.visualTheme === 'graphite' || data.visualTheme === 'luma-light' || data.visualTheme === 'ios-dark' || data.visualTheme === 'titanium' || data.visualTheme === 'rose-quartz' || data.visualTheme === 'lilac-velvet') {
      setVisualTheme(data.visualTheme);
    }
    if (
      data.accentPreset === 'mono' ||
      data.accentPreset === 'orange' ||
      data.accentPreset === 'lime' ||
      data.accentPreset === 'blue' ||
      data.accentPreset === 'green' ||
      data.accentPreset === 'rose' ||
      data.accentPreset === 'lavender'
    ) {
      setAccentPreset(data.accentPreset);
    }
    if (typeof data.coopRoomCode === 'string') setCoopRoomCode(data.coopRoomCode);
    if (Array.isArray(data.bodyMeasurements)) setBodyMeasurements(data.bodyMeasurements);
    if (data.mealPrepPlan && typeof data.mealPrepPlan === 'object') setMealPrepPlan(data.mealPrepPlan);
    if (data.seasonPhase === 'bulk' || data.seasonPhase === 'maintain' || data.seasonPhase === 'cut') {
      setSeasonPhase(data.seasonPhase);
    }
    if (data.morningCheckIn) setMorningCheckIn(data.morningCheckIn);
    if (data.setTags && typeof data.setTags === 'object') setSetTags(data.setTags);
    if (data.equipmentNotes && typeof data.equipmentNotes === 'object') setEquipmentNotes(data.equipmentNotes);
    if (data.progressionStreaks && typeof data.progressionStreaks === 'object') setProgressionStreaks(data.progressionStreaks);
    setSnapshots(await listSafetySnapshots());
  };

  const buildCurrentPayloadRef = useRef(buildCurrentPayload);
  buildCurrentPayloadRef.current = buildCurrentPayload;
  const applyBackupPayloadRef = useRef(applyBackupPayload);
  applyBackupPayloadRef.current = applyBackupPayload;

  const getAccountSyncTsKey = (uid: string) => `ironcore_acct_sync_ts_${uid}`;

  const runAccountPull = useCallback(
    async (uid: string, opts?: { forceApply?: boolean; silent?: boolean }) => {
      if (!navigator.onLine) {
        setCloudSyncStatus('offline');
        return;
      }
      setCloudSyncStatus('syncing');
      const res = await pullAccountStateFromCloud();
      if (!res.ok) {
        setCloudSyncStatus('error');
        if (!opts?.silent && res.error) showToast(res.error, 2600);
        return;
      }

      const storedTs = localStorage.getItem(getAccountSyncTsKey(uid));
      const localKnownTs = lastRemoteUpdatedAtRef.current || storedTs;

      if (res.found && res.payload) {
        const remoteTs = res.updatedAt || '';
        const shouldApply =
          Boolean(opts?.forceApply) ||
          !localKnownTs ||
          (Boolean(remoteTs) && remoteTs > localKnownTs);

        if (shouldApply) {
          isApplyingRemoteSyncRef.current = true;
          try {
            await applyBackupPayloadRef.current(res.payload, 'Синхронизация аккаунта');
            if (remoteTs) {
              lastRemoteUpdatedAtRef.current = remoteTs;
              try { localStorage.setItem(getAccountSyncTsKey(uid), remoteTs); } catch { /* ignore quota */ }
            }
            if (!opts?.silent) {
              showToast('Данные аккаунта синхронизированы ✓', 2200);
            }
          } finally {
            window.setTimeout(() => {
              isApplyingRemoteSyncRef.current = false;
            }, 600);
          }
        }
        setCloudSyncStatus('saved');
        return;
      }

      // First time this account ever synced: seed the cloud with current local state
      const payload = buildCurrentPayloadRef.current();
      const pushRes = await pushAccountStateToCloud(payload);
      if (pushRes.ok && pushRes.updatedAt) {
        lastRemoteUpdatedAtRef.current = pushRes.updatedAt;
        try { localStorage.setItem(getAccountSyncTsKey(uid), pushRes.updatedAt); } catch { /* ignore quota */ }
        lastPushedRevRef.current = stateRevRef.current;
        setCloudSyncStatus('saved');
      } else {
        setCloudSyncStatus('error');
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const runAccountPush = useCallback(async (silent = true) => {
    if (!cloudAccount || cloudAccount.isAnonymous) return;
    if (isApplyingRemoteSyncRef.current) return;
    if (!navigator.onLine) {
      setCloudSyncStatus('offline');
      return;
    }
    const rev = stateRevRef.current;
    if (silent && rev === lastPushedRevRef.current) return;
    const payload = buildCurrentPayloadRef.current();

    setCloudSyncStatus('syncing');
    const res = await pushAccountStateToCloud(payload);
    if (res.ok && res.updatedAt) {
      lastPushedRevRef.current = rev;
      lastRemoteUpdatedAtRef.current = res.updatedAt;
      try { localStorage.setItem(getAccountSyncTsKey(cloudAccount.userId), res.updatedAt); } catch { /* ignore quota */ }
      setCloudSyncStatus('saved');
    } else {
      setCloudSyncStatus('error');
      if (!silent && res.error) showToast(res.error, 2600);
      if (silent && navigator.onLine) {
        if (syncDebounceTimerRef.current !== null) {
          window.clearTimeout(syncDebounceTimerRef.current);
        }
        syncDebounceTimerRef.current = window.setTimeout(() => {
          syncDebounceTimerRef.current = null;
          void runAccountPush(true);
        }, 8000);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudAccount]);

  const handleManualAccountSync = async () => {
    if (!cloudAccount || cloudAccount.isAnonymous || manualSyncing) return;
    NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
    setManualSyncing(true);
    try {
      const hasLocalUnsynced = stateRevRef.current !== lastPushedRevRef.current;
      if (hasLocalUnsynced) {
        await runAccountPush(false);
      }
      await runAccountPull(cloudAccount.userId, { silent: false });
      if (!hasLocalUnsynced) {
        await runAccountPush(false);
      }
      showToast('Облако аккаунта обновлено ✓', 2000);
    } finally {
      setManualSyncing(false);
    }
  };

  // Handle deep-linked legal documents from LandingPage footer (/?legal=privacy|consent|terms|subscription)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const legalParam = params.get('legal');
      if (
        legalParam === 'privacy' ||
        legalParam === 'consent' ||
        legalParam === 'terms' ||
        legalParam === 'subscription'
      ) {
        openLegalDocs(legalParam);
        params.delete('legal');
        const nextQuery = params.toString();
        const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', nextUrl);
      }
    } catch {
      // ignore invalid URL environments
    }
  }, []);

  // Step 1: Initial Pull / Seed whenever a real account (Google / Email / Apple) signs in (after IDB hydration)
  useEffect(() => {
    if (!isHydrated) return;
    const uid = cloudAccount && !cloudAccount.isAnonymous ? cloudAccount.userId : null;
    if (!uid) {
      accountSyncReadyUserRef.current = null;
      lastRemoteUpdatedAtRef.current = null;
      lastPushedRevRef.current = -1;
      return;
    }
    if (accountSyncReadyUserRef.current === uid) return;

    let cancelled = false;
    void runAccountPull(uid, { silent: true }).finally(() => {
      if (!cancelled) {
        accountSyncReadyUserRef.current = uid;
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isHydrated, cloudAccount, runAccountPull]);

  // Step 2: Auto-Push on ANY app state change (debounced 2.5s)
  useEffect(() => {
    const uid = cloudAccount && !cloudAccount.isAnonymous ? cloudAccount.userId : null;
    if (!uid || accountSyncReadyUserRef.current !== uid) return;
    if (isApplyingRemoteSyncRef.current) return;
    stateRevRef.current += 1;

    if (syncDebounceTimerRef.current !== null) {
      window.clearTimeout(syncDebounceTimerRef.current);
    }
    syncDebounceTimerRef.current = window.setTimeout(() => {
      syncDebounceTimerRef.current = null;
      void runAccountPush(true);
    }, 2500);

    return () => {
      if (syncDebounceTimerRef.current !== null) {
        window.clearTimeout(syncDebounceTimerRef.current);
        syncDebounceTimerRef.current = null;
      }
    };
  }, [
    cloudAccount,
    runAccountPush,
    programs,
    activeProgramId,
    programPositions,
    exercises,
    completedSets,
    mealTemplates,
    nutritionLog,
    shoppingList,
    iosSettings,
    dayOverrides,
    weightMemory,
    freestyleItems,
    isFreestyleMode,
    userProfile,
    favoriteRecipes,
    waterMl,
    supplementsDone,
    visualTheme,
    accentPreset,
    coopRoomCode,
    bodyMeasurements,
    mealPrepPlan,
    seasonPhase,
    morningCheckIn,
    setTags,
    equipmentNotes,
    progressionStreaks,
    workoutSessions,
    nutritionDays,
  ]);

  // Step 3: Pull on foreground focus & flush on background hide (cross-device continuity)
  useEffect(() => {
    const uid = cloudAccount && !cloudAccount.isAnonymous ? cloudAccount.userId : null;
    if (!uid) return;

    const flushPendingPush = () => {
      if (syncDebounceTimerRef.current !== null) {
        window.clearTimeout(syncDebounceTimerRef.current);
        syncDebounceTimerRef.current = null;
      }
      return runAccountPush(true);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void flushPendingPush();
      } else if (document.visibilityState === 'visible') {
        const now = Date.now();
        if (now - lastForegroundPullAtRef.current > 8_000) {
          lastForegroundPullAtRef.current = now;
          void runAccountPull(uid, { silent: true });
        }
      }
    };

    const onPageHide = () => {
      void flushPendingPush();
    };

    const onFlushBeforeUpdate = () => {
      void flushPendingPush().finally(() => {
        window.dispatchEvent(new CustomEvent('ironcore:flush-sync-done'));
      });
    };

    const onOnline = () => {
      void runAccountPush(true);
      void runAccountPull(uid, { silent: true });
    };

    const onFocus = () => {
      const now = Date.now();
      if (now - lastForegroundPullAtRef.current > 8_000) {
        lastForegroundPullAtRef.current = now;
        void runAccountPull(uid, { silent: true });
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('ironcore:flush-sync-before-update', onFlushBeforeUpdate);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('ironcore:flush-sync-before-update', onFlushBeforeUpdate);
      window.removeEventListener('online', onOnline);
    };
  }, [cloudAccount, runAccountPush, runAccountPull]);

  const handleImportBackup = async (file?: File) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('Файл бэкапа слишком большой (макс. 2 МБ)', 4000);
      return;
    }
    try {
      const text = await file.text();
      const raw = safeJsonParse<unknown>(text, 2 * 1024 * 1024);
      const safeFileName = sanitizePlainText(file.name, 40);

      const { isEncryptedBackupEnvelope } = await import('./utils/cryptoBackup');
      if (isEncryptedBackupEnvelope(raw)) {
        setPromptDialog({
          title: 'Расшифровка бэкапа',
          placeholder: 'Введи пароль от файла бэкапа',
          value: '',
          confirmLabel: 'Расшифровать',
          onSubmit: (passphrase: string) => {
            const secret = passphrase.trim();
            if (secret.length < 6) {
              showToast('Введи корректный пароль', 3000);
              return;
            }
            setPromptDialog(null);
            void (async () => {
              try {
                const { decryptBackupInWorker } = await import('./services/backgroundWorker');
                const decrypted = await decryptBackupInWorker(raw, secret);
                const sanitized = sanitizeBackupPayload(decrypted, syncCode);
                await applyBackupPayload(sanitized, `Перед импортом ${safeFileName}`);
                NativeiOSBridge.haptic('heavy', iosSettings.hapticsEnabled);
                showToast('Зашифрованный бэкап расшифрован и восстановлен ✓', 4000);
              } catch (err) {
                showToast(
                  err instanceof Error ? err.message : 'Неверный пароль или повреждённый файл',
                  4000
                );
              }
            })();
          },
        });
        return;
      }

      const sanitized = sanitizeBackupPayload(raw, syncCode);
      await applyBackupPayload(sanitized, `Перед импортом ${safeFileName}`);
      NativeiOSBridge.haptic('heavy', iosSettings.hapticsEnabled);
      showToast('Бэкап и все программы восстановлены ✓', 4000);
    } catch {
      showToast('Ошибка чтения или проверки JSON файла', 4000);
    }
  };


  const tabsList: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: 'workout', label: 'Тренировка', icon: <DumbbellIcon className="w-[18px] h-[18px]" /> },
    { id: 'fridge', label: 'Кухня', icon: <FridgeIcon className="w-[18px] h-[18px]" /> },
    { id: 'calc', label: '1ПМ', icon: <BoltIcon className="w-[18px] h-[18px]" /> },
  ];

  const readinessOptions = [
    { label: '-5%', val: -5 },
    { label: '-2.5%', val: -2.5 },
    { label: '0% План', val: 0 },
    { label: '+2.5%', val: 2.5 },
  ];
  const activeReadinessIdx = Math.max(0, readinessOptions.findIndex((o) => o.val === readinessShift));

  return (
    <div className="ic-app-shell min-h-[100dvh] relative transition-colors duration-300">
      {isWinterActive && (
        <Suspense fallback={null}>
          <WinterSnowOverlay
            level={winterModeLevel}
            isLightTheme={visualTheme === 'luma-light'}
            workoutProgress={flatDaySets.length > 0 ? completedSetsCount / flatDaySets.length : 0}
            hapticsEnabled={iosSettings.hapticsEnabled}
            isPaused={isGymFocusOpen}
          />
        </Suspense>
      )}
      <LiveAmbientStateSync />


      {/* ================= PWA SMART UPDATE PROMPT ================= */}
      <PwaUpdateBanner hapticsEnabled={iosSettings.hapticsEnabled} />
      <CookieConsentBanner hapticsEnabled={iosSettings.hapticsEnabled} />

      {/* ================= FULL-SCREEN GYM FOCUS MODE (LAZY + ERROR BOUNDARY) ================= */}
      {isGymFocusOpen && (
        <ErrorBoundary moduleName="Режим зала">
          <Suspense fallback={null}>
            <GymFocusModal
              isOpen={isGymFocusOpen}
              onClose={() => setIsGymFocusOpen(false)}
              activeProgramTitle={activeProgram.title}
              dayTitle={dayObj.title}
              nextPendingSet={nextPendingSet}
              completedCount={completedSetsCount}
              totalCount={flatDaySets.length}
              dayTonnage={dayTonnage}
              startTimer={startTimer}
              stopTimer={stopTimer}
              onCompleteSetWithOutcome={handleCompleteSetWithOutcome}
              onAdjustReadiness={(delta) => setReadinessShift((r) => Math.max(-10, Math.min(10, r + delta)))}
              readinessShift={readinessShift}
              hapticsEnabled={iosSettings.hapticsEnabled}
              soundEnabled={iosSettings.soundEffectsEnabled}
              onOpenSummary={() => setIsSummaryOpen(true)}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {/* ================= MEDIAPIPE GPU FORM CHECK (LAZY + ERROR BOUNDARY) ================= */}
      {isFormCheckOpen && (
        <ErrorBoundary moduleName="Анализ техники">
          <Suspense fallback={null}>
            <FormCheckVision
              isOpen={isFormCheckOpen}
              onClose={() => setIsFormCheckOpen(false)}
              hapticsEnabled={iosSettings.hapticsEnabled}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {/* ================= HUD VIDEO TELEMETRY RECORDER (LAZY + ERROR BOUNDARY) ================= */}
      {Boolean(hudVideoTarget) && (
        <ErrorBoundary moduleName="Видео подхода">
          <Suspense fallback={null}>
            <HudVideoRecorder
              isOpen={Boolean(hudVideoTarget)}
              onClose={() => setHudVideoTarget(null)}
              target={
                hudVideoTarget || {
                  exerciseName: 'IRON CORE',
                  weightKg: null,
                  reps: 1,
                  setNumber: 1,
                  effectivePct: 0,
                  programTitle: activeProgram.title,
                }
              }
              hapticsEnabled={iosSettings.hapticsEnabled}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {/* ================= CINEMATIC POST-WORKOUT SUMMARY MODAL ================= */}
      {isSummaryOpen && (
        <ErrorBoundary moduleName="Итоги тренировки" compact>
          <Suspense fallback={null}>
            <WorkoutSummaryModal
              isOpen={isSummaryOpen}
              onClose={() => setIsSummaryOpen(false)}
              programTitle={isFreestyleMode ? 'Свободная тренировка' : activeProgram.title}
              dayTitle={isFreestyleMode ? 'Свободная сессия' : `Нед. ${weekObj.week} · ${dayObj.title}`}
              dayTonnage={dayTonnage}
              tonnageDelta={tonnageDelta}
              completedSetsCount={completedSetsCount}
              totalSetsCount={flatDaySets.length}
              recoveryScore={recoveryIndex.score}
              todayMuscleLoad={todayMuscleLoad}
              hapticsEnabled={iosSettings.hapticsEnabled}
              onShareWorkout={() => {
                void handleShareWorkout();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {/* ================= IRON CORE 8.0: PRIVATE OPFS LAB (VIDEO A/B + PHOTO TIMELINE) ================= */}
      {isLabOpen && (
        <ErrorBoundary moduleName="Лаборатория">
          <Suspense fallback={null}>
            <LabVaultModal
              isOpen={isLabOpen}
              initialTab={labInitialTab}
              onClose={closeLabModal}
              hapticsEnabled={iosSettings.hapticsEnabled}
              showToast={showToast}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {/* ================= IRON CORE 8.0: 15-SECOND ENGINEERING ONBOARDING ================= */}
      {isOnboardingOpen && (
        <Suspense fallback={null}>
          <OnboardingModal
            isOpen={isOnboardingOpen}
            programs={programs}
            initialName={userProfile.name}
            initialGender={userProfile.gender === 'female' ? 'female' : 'male'}
            initialBodyweight={nutritionLog.bodyweight}
            initialBench={exercises.find((e) => e.id === 'bench')?.oneRepMax || 100}
            initialSquat={exercises.find((e) => e.id === 'squat')?.oneRepMax || 130}
            initialDeadlift={exercises.find((e) => e.id === 'deadlift')?.oneRepMax || 150}
            hapticsEnabled={iosSettings.hapticsEnabled}
            onSkip={() => {
              setUserProfile((p) => ({ ...p, onboarded: true }));
              markOnboardingCompleted();
            }}
            onComplete={(res) => {
              setUserProfile((p) => ({ ...p, name: res.name, gender: res.gender, onboarded: true }));
              setNutritionLog((n) => ({ ...n, bodyweight: res.bodyweightKg }));
              setSeasonPhase(res.seasonPhase);
              handleUpdate1RM('bench', res.bench1RM);
              handleUpdate1RM('squat', res.squat1RM);
              handleUpdate1RM('deadlift', res.deadlift1RM);
              if (res.recommendedProgramId) setActiveProgramId(res.recommendedProgramId);
              markOnboardingCompleted();
              if (!hasCompletedOnboardingTour()) {
                window.setTimeout(() => openOnboardingTour(res.gender, 'full'), 80);
              } else {
                showToast('Настройки сохранены ✓', 3000);
              }
            }}
          />
        </Suspense>
      )}

      {/* ================= PHASE 2: 4-CHAPTER LIVE UI SPOTLIGHT TOUR ================= */}
      {isTourOpen && !isOnboardingOpen && (
        <Suspense fallback={null}>
          <OnboardingTourOverlay
            isOpen={isTourOpen}
            mode={tourMode}
            gender={userProfile.gender === 'female' ? 'female' : tourGender}
            activeTab={activeTab === 'recipes' ? 'fridge' : activeTab}
            hapticsEnabled={iosSettings.hapticsEnabled}
            onNavigateTab={(tab) => setActiveTab(tab)}
            onFinish={(reason) => {
              markOnboardingTourCompleted();
              closeOnboardingTour();
              setActiveTab('workout');
              showToast(
                reason === 'skipped' ? TOUR_SKIP_TOAST_MESSAGE : 'Инструктаж завершён',
                reason === 'skipped' ? 3000 : 2600
              );
            }}
          />
        </Suspense>
      )}

      {/* ================= IRON CORE 8.1: SOFT PAYWALL & LEGAL DOCS ================= */}
      <Suspense fallback={null}>
        <IronCoreProModal hapticsEnabled={iosSettings.hapticsEnabled} showToast={showToast} />
        <LegalDocsModal hapticsEnabled={iosSettings.hapticsEnabled} />
      </Suspense>

      {/* ================= LUXURY AUTH GATE (APPLE / GOOGLE / GUEST) ================= */}
      {isAuthGateOpen && (
        <Suspense fallback={null}>
          <AuthGateScreen
            isOpen={isAuthGateOpen}
            hapticsEnabled={iosSettings.hapticsEnabled}
            onContinueGuest={() => {
              setIsAuthGateOpen(false);
              if (!hasCompletedOnboarding()) {
                window.setTimeout(() => openOnboardingModal(), 260);
              }
            }}
          />
        </Suspense>
      )}

      {/* ================= HARDWARE MINIMALIST SPLASH SCREEN ================= */}
      <SplashScreen
        isReady={isHydrated}
        hapticsEnabled={iosSettings.hapticsEnabled}
        soundEnabled={iosSettings.soundEffectsEnabled}
        calibrationKg={sbdTotal}
        onExitStart={() => setSplashExiting(true)}
      />

      {/* ================= DYNAMIC ISLAND BAR ================= */}
      <DynamicIslandBar
        expanded={islandExpanded}
        setExpanded={setIslandExpanded}
        activeProgramTitle={activeProgram.title}
        nextPendingSet={nextPendingSet}
        flatDaySets={flatDaySets}
        completedCount={completedSetsCount}
        totalCount={flatDaySets.length}
        dayTonnage={dayTonnage}
        startTimer={startTimer}
        stopTimer={stopTimer}
        onCompleteNext={handleCompleteNextSet}
        onFinishWorkout={handleFinishWorkoutFromIsland}
        onOpenBarbell3D={handleOpenBarbellFromIsland}
        onAdjustWeight={handleAdjustIslandWeight}
        onAdjustReps={handleAdjustIslandReps}
        hapticsEnabled={iosSettings.hapticsEnabled}
        toastMessage={storageBanner}
        undoLabel={undoBanner}
        onUndo={handleUndoLastAction}
        ghostBadge={ghostPacer.compactBadge}
        coopNudge={(iosSettings.coopNudgePosition || 'dock') === 'island' ? coopLastNudge : null}
        onDismissCoopNudge={handleDismissCoopNudge}
        hidden={isAnyModalOpen}
      />
      {(isInLiveRoom || coopLastNudge) && (
        <Suspense fallback={null}>
          <CoopNudgeOverlay
            position={iosSettings.coopNudgePosition || 'dock'}
            hapticsEnabled={iosSettings.hapticsEnabled}
          />
        </Suspense>
      )}

      {/* ================= MAIN APP STAGE ================= */}
      <div
        ref={registerAppStageElement}
        className={`app-stage max-w-xl mx-auto px-4 pt-[calc(4.6rem+var(--sat))] sm:pt-[calc(4.75rem+var(--sat))] pb-32 ${splashExiting ? 'ic-stage-reveal' : ''}`}
      >


        {/* ================= BETA iOS INSTALL GUIDE (SAFARI / TELEGRAM WEBVIEW) ================= */}
        <BetaInstallBanner hapticsEnabled={iosSettings.hapticsEnabled} />

        {/* ================= LUMA-STYLE CLEAN TOP BAR ================= */}
        <header className="animate-cascade pb-2" style={{ animationDelay: '0ms' }}>
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                if (activeTab === 'workout') {
                  setIsProgramsSheetOpen(true);
                } else {
                  navigateToTab('workout');
                }
              }}
              className="ic-tactile luma-surface-pill inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-medium min-w-0"
            >
              <span className="w-2 h-2 rounded-full bg-[#4ade80] shrink-0" />
              <span className="truncate">
                {activeTab === 'workout'
                  ? isFreestyleMode
                    ? 'Свободная'
                    : activeProgram.title
                  : activeTab === 'recipes'
                  ? 'Рецепты'
                  : activeTab === 'fridge'
                  ? 'Кухня'
                  : 'Сила и 1ПМ'}
              </span>
              {activeTab === 'workout' && <ChevronDownIcon className="w-3.5 h-3.5 text-[#8b9490] shrink-0" />}
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <button
                data-tour="coop-btn"
                onClick={() => {
                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                  setIsCloudSheetOpen(true);
                }}
                className={`ic-press-sm luma-surface-pill w-9 h-9 rounded-full flex items-center justify-center ${
                  isInLiveRoom ? 'text-emerald-400 border-emerald-400/40' : ''
                }`}
                title="Облако и Co-op зал"
              >
                <CloudIcon className="w-4 h-4" />
              </button>
              {isWinterActive && isInLiveRoom && (
                <button
                  type="button"
                  onClick={() => {
                    const now = Date.now();
                    const prev = snowballComboRef.current;
                    const count = now - prev.lastAt < 1800 ? prev.count + 1 : 1;
                    snowballComboRef.current = { count, lastAt: now };
                    liveRoomRef.current?.sendReaction('', 'Морозный пинг');
                    if (count >= 5) {
                      snowballComboRef.current = { count: 0, lastAt: 0 };
                      NativeiOSBridge.haptic('success', iosSettings.hapticsEnabled);
                      if (winterModeLevel === 'full') triggerNewYearFirework();
                      showToast('Морозный салют отправлен напарнику!', 2200);
                    } else {
                      NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                      if (winterModeLevel === 'full') triggerWinterSnowball();
                      showToast('Морозный пинг отправлен напарнику', 1800);
                    }
                  }}
                  className="ic-press-sm ic-winter-snowball-btn h-9 px-2.5 rounded-full flex items-center justify-center gap-1 text-xs font-mono font-semibold"
                  title="Отправить морозный пинг напарнику"
                  aria-label="Отправить морозный пинг напарнику"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5" aria-hidden="true"><path d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M19.07 4.93 4.93 19.07" /></svg>
                  {daysToNewYear !== null && daysToNewYear > 0 && (
                    <span className="text-[10px] opacity-90">{daysToNewYear}д</span>
                  )}
                </button>
              )}
              {isWinterActive && !isInLiveRoom && daysToNewYear !== null && daysToNewYear > 0 && (
                <span
                  className="ic-winter-days-chip h-7 px-2 rounded-full inline-flex items-center font-mono text-[10px] font-semibold"
                  title={new Date().getMonth() === 11 ? 'Дней до Нового года' : 'Дней до весны'}
                  aria-label={`Осталось ${daysToNewYear} дней`}
                >
                  {daysToNewYear}д
                </span>
              )}
              <button
                data-tour="settings-btn"
                onClick={() => {
                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                  setIsSettingsSheetOpen(true);
                }}
                className="ic-press-sm luma-surface-pill w-9 h-9 rounded-full flex items-center justify-center"
                title="Настройки"
              >
                <SettingsIcon className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                  setIsProfileSheetOpen(true);
                }}
                className={`w-9 h-9 rounded-full font-semibold text-xs flex items-center justify-center active:scale-90 transition-transform overflow-hidden ${
                  resolvedAvatarSrc
                    ? 'border border-[rgba(255,255,255,0.18)] bg-[var(--ic-card-bg)]'
                    : 'luma-primary-btn'
                }`}
                title={`Профиль: ${userProfile.name}`}
              >
                {resolvedAvatarSrc ? (
                  <img
                    src={resolvedAvatarSrc}
                    alt={userProfile.name}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  (userProfile.name.trim().charAt(0) || 'А').toUpperCase()
                )}
              </button>
            </div>
          </div>
        </header>

        {/* ================= LIVE CO-OP 2.0 PARTNER HUD ================= */}
        {isInLiveRoom && (
          <Suspense fallback={null}>
            <CoopLiveHudBar
              myName={userProfile.name.trim() || 'Атлет'}
              myWeightKg={nextPendingSet?.weightKg ?? null}
              hapticsEnabled={iosSettings.hapticsEnabled}
              onOpenLobby={() => setIsCloudSheetOpen(true)}
              onPassTurn={handlePassCoopTurn}
              onCelebratePr={(partnerName) => {
                liveRoomRef.current?.sendReaction('', 'С новым рекордом!');
                showToast(`Поздравление отправлено: ${partnerName}`, 2200);
              }}
            />
          </Suspense>
        )}

        <div
          key={activeTab}
          className={
            tabDir === 'right'
              ? 'ic-tab-from-right'
              : tabDir === 'left'
              ? 'ic-tab-from-left'
              : ''
          }
        >
        {/* ================= TAB 1: АКТИВНАЯ ПРОГРАММА (ZERO-SCROLL FOCUS + CO-OP 2.0) ================= */}
        {activeTab === 'workout' && (
          <div className={isInLiveRoom && coopViewMode === 'split' && coopHasPeers ? 'max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-4 items-start' : ''}>
          {(!isInLiveRoom || coopViewMode !== 'partner' || !coopHasPeers) && (
          <ErrorBoundary moduleName="Тренировка" compact>
            <WorkoutTab
              isFreestyleMode={isFreestyleMode}
              isFreestyleBuilderOpen={isFreestyleBuilderOpen}
              setIsFreestyleBuilderOpen={setIsFreestyleBuilderOpen}
              freestyleItems={freestyleItems}
              setFreestyleItems={setFreestyleItems}
              fsName={fsName}
              setFsName={setFsName}
              fsWeight={fsWeight}
              setFsWeight={setFsWeight}
              fsReps={fsReps}
              setFsReps={setFsReps}
              fsSets={fsSets}
              setFsSets={setFsSets}
              handleAddFreestyleExercise={handleAddFreestyleExercise}
              handleSaveFreestyleAsProgram={handleSaveFreestyleAsProgram}
              activeProgram={activeProgram}
              weekObj={weekObj}
              dayObj={dayObj}
              selectedDayIdx={selectedDayIdx}
              dayTransitionDir={dayTransitionDir}
              currentDayStorageKey={currentDayStorageKey}
              currentDayOverride={currentDayOverride}
              readinessShift={readinessShift}
              setReadinessShift={setReadinessShift}
              recoveryIndex={recoveryIndex}
              computedDayItems={computedDayItems}
              flatDaySets={flatDaySets}
              nextPendingSet={nextPendingSet}
              completedSets={completedSets}
              completedSetsCount={completedSetsCount}
              dayTonnage={dayTonnage}
              tonnageDelta={tonnageDelta}
              recentBurstSetKey={recentBurstSetKey}
              editingItemIdx={editingItemIdx}
              setEditingItemIdx={setEditingItemIdx}
              openMenuIdx={openMenuIdx}
              setOpenMenuIdx={setOpenMenuIdx}
              expandedDoneItems={expandedDoneItems}
              setExpandedDoneItems={setExpandedDoneItems}
              isAddingExtraEx={isAddingExtraEx}
              setIsAddingExtraEx={setIsAddingExtraEx}
              extraExName={extraExName}
              setExtraExName={setExtraExName}
              extraExWeight={extraExWeight}
              setExtraExWeight={setExtraExWeight}
              extraExReps={extraExReps}
              setExtraExReps={setExtraExReps}
              extraExSets={extraExSets}
              setExtraExSets={setExtraExSets}
              handleAddExtraExerciseToday={handleAddExtraExerciseToday}
              handleRemoveExtraExercise={handleRemoveExtraExercise}
              handleResetDayOverrides={handleResetDayOverrides}
              handleUpdateItemOverride={handleUpdateItemOverride}
              handleUpdateBlockOverride={handleUpdateBlockOverride}
              handleWorkoutTouchStart={handleWorkoutTouchStart}
              handleWorkoutTouchEnd={handleWorkoutTouchEnd}
              toggleSet={toggleSet}
              openHudRecorder={openHudRecorder}
              setActivePlateTarget={setActivePlateTarget}
              setIsBarbellSheetOpen={setIsBarbellSheetOpen}
              setConfirmDialog={setConfirmDialog}
              iosSettings={iosSettings}
              showToast={showToast}
              onOpenFocus={() => setIsGymFocusOpen(true)}
              onOpenDaySelector={() => setIsDaySelectorSheetOpen(true)}
              onToggleFreestyle={() => {
                NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                setIsFreestyleMode((f) => {
                  const next = !f;
                  setIsFreestyleBuilderOpen(next && freestyleItems.length === 0);
                  return next;
                });
                setEditingItemIdx(null);
                setOpenMenuIdx(null);
              }}
              onOpenFormCheck={() => setIsFormCheckOpen(true)}
              onShareWorkout={() => void handleShareWorkout()}
              onOpenSummary={() => setIsSummaryOpen(true)}
              voiceActive={voiceActive}
              onToggleVoiceCoach={handleToggleVoiceCoach}
              seasonPhase={seasonPhase}
              morningCheckIn={morningCheckIn}
              onSaveCheckIn={setMorningCheckIn}
              setTags={setTags}
              onCycleSetTag={handleCycleSetTag}
              equipmentNotes={equipmentNotes}
              onUpdateEquipmentNote={(exName, note) =>
                setEquipmentNotes((prev) => ({ ...prev, [exName]: note.trim() }))
              }
              progressionStreaks={progressionStreaks}
              onApplyAutoProgression={handleApplyAutoProgression}
              workoutSessions={workoutSessions}
            />
          </ErrorBoundary>
          )}
          {isInLiveRoom && (coopViewMode === 'partner' || coopViewMode === 'split') && coopActivePeer && (
            <ErrorBoundary moduleName="Напарник" compact>
              <Suspense fallback={null}>
                <CoopPartnerWorkoutScreen
                  partner={coopActivePeer}
                  myName={userProfile.name.trim() || 'Атлет'}
                  myWeightKg={nextPendingSet?.weightKg ?? null}
                  myDots={dotsScore}
                  hapticsEnabled={iosSettings.hapticsEnabled}
                  onSendNudge={(label) => {
                    liveRoomRef.current?.sendReaction('', label);
                    showToast(`Отправлено напарнику: ${label}`, 2200);
                  }}
                  onPassTurn={handlePassCoopTurn}
                  onBackToMine={coopViewMode === 'partner' ? handleBackToMyWorkout : undefined}
                />
              </Suspense>
            </ErrorBoundary>
          )}
          </div>
        )}

        {/* ================= TAB 2: КУХНЯ И РЕЦЕПТЫ (LAZY FEATURE) ================= */}
        {activeTab === 'fridge' && (
          <ErrorBoundary moduleName="Кухня" compact>
            <Suspense fallback={<div className="ic-arch-skeleton h-64 mt-1" />}>
              <KitchenTab
                recipesContent={
                  <ErrorBoundary moduleName="Рецепты" compact>
                    <Suspense fallback={<div className="ic-arch-skeleton h-56" />}>
                      <RecipesTab
                        recipeSearch={recipeSearch}
                        setRecipeSearch={setRecipeSearch}
                        recipeCategory={recipeCategory}
                        setRecipeCategory={setRecipeCategory}
                        recipeSort={recipeSort}
                        setRecipeSort={setRecipeSort}
                        filteredRecipes={filteredRecipes}
                        favoriteRecipes={favoriteRecipes}
                        aiFoodLoading={aiFoodLoading}
                        iosSettings={iosSettings}
                        handleFoodPhotoUpload={handleFoodPhotoUpload}
                        setIsAddRecipeSheetOpen={setIsAddRecipeSheetOpen}
                        setRecipePortionScale={setRecipePortionScale}
                        setActiveRecipeSheet={setActiveRecipeSheet}
                        toggleFavoriteRecipe={toggleFavoriteRecipe}
                        addRecipeIngredientsToShoppingList={addRecipeIngredientsToShoppingList}
                        addMealToLog={addMealToLog}
                        showToast={showToast}
                      />
                    </Suspense>
                  </ErrorBoundary>
                }
                kitchenSubTab={kitchenSubTab}
                setKitchenSubTab={setKitchenSubTab}
                targetKcal={targetKcal}
                targetProtein={targetProtein}
                dayTonnage={dayTonnage}
                tonnageBonusKcal={tonnageBonusKcal}
                seasonPhase={seasonPhase}
                setSeasonPhase={setSeasonPhase}
                mealPrepPlan={mealPrepPlan}
                setMealPrepPlan={setMealPrepPlan}
                nutritionLog={nutritionLog}
                setNutritionLog={setNutritionLog}
                nutritionTotals={nutritionTotals}
                waterMl={waterMl}
                setWaterMl={setWaterMl}
                supplementsDone={supplementsDone}
                setSupplementsDone={setSupplementsDone}
                mealTemplates={mealTemplates}
                setMealTemplates={setMealTemplates}
                fridgeMatchedRecipes={fridgeMatchedRecipes}
                selectedFridgeItems={selectedFridgeItems}
                nutritionDays={nutritionDays}
                todayWorkoutTitle={isFreestyleMode ? 'Свободная сессия' : dayObj?.title || ''}
                todayWorkoutExercises={(isFreestyleMode ? freestyleItems : dayObj?.items || []).map((it) => it.name)}
                setSelectedFridgeItems={setSelectedFridgeItems}
                toggleFridgeItem={toggleFridgeItem}
                chefRecipe={chefRecipe}
                setChefRecipe={setChefRecipe}
                shoppingList={shoppingList}
                setShoppingList={setShoppingList}
                newShoppingInput={newShoppingInput}
                setNewShoppingInput={setNewShoppingInput}
                handleAddManualShoppingItem={handleAddManualShoppingItem}
                prevNutritionDay={prevNutritionDay}
                handleRepeatYesterdayMeals={handleRepeatYesterdayMeals}
                addMealToLog={addMealToLog}
                setIsQuickAddMealOpen={setIsQuickAddMealOpen}
                onOpenQuickAdd={openQuickAddForSlot}
                handleFoodPhotoUpload={handleFoodPhotoUpload}
                aiFoodLoading={aiFoodLoading}
                setRecipePortionScale={setRecipePortionScale}
                setActiveRecipeSheet={setActiveRecipeSheet}
                iosSettings={iosSettings}
                showToast={showToast}
              />
            </Suspense>
          </ErrorBoundary>
        )}

        {/* ================= TAB 4: СИЛА & АНАЛИТИКА (LAZY FEATURE) ================= */}
        {activeTab === 'calc' && (
          <ErrorBoundary moduleName="Аналитика" compact>
            <Suspense fallback={<div className="ic-arch-skeleton h-64 mt-1" />}>
              <AnalyticsTab
                exercises={exercises}
                handleUpdate1RM={handleUpdate1RM}
                sbdTotal={sbdTotal}
                dotsScore={dotsScore}
                userProfile={userProfile}
                nutritionLog={nutritionLog}
                workoutSessions={workoutSessions}
                bodyMeasurements={bodyMeasurements}
                setBodyMeasurements={setBodyMeasurements}
                todayMuscleLoad={todayMuscleLoad}
                weekMuscleLoad={weekMuscleLoad}
                iosSettings={iosSettings}
                setSelectedHistoryDate={setSelectedHistoryDate}
                showToast={showToast}
                onApplyDeload={() => {
                  setReadinessShift(-15);
                  showToast('Deload −15% активирован на рабочие веса ✓', 3000);
                }}
                onOpenCycleReport={handleOpenCycleReport}
                onExportCycleCsv={handleExportCycleCsv}
                onBody3DActiveChange={setIsBody3DActive}
              />
            </Suspense>
          </ErrorBoundary>
        )}
        </div>
      </div>

      {/* ================= BOTTOM SHEET: МЕНЕДЖЕР ПРОГРАММ ================= */}
      {(hasOpenedProgramsSheet || isProgramsSheetOpen) && (
        <Suspense fallback={null}>
          <ProgramsSheet
            isProgramsSheetOpen={isProgramsSheetOpen}
            setIsProgramsSheetOpen={setIsProgramsSheetOpen}
            programs={programs}
            activeProgram={activeProgram}
            programPositions={programPositions}
            programsSheetMode={programsSheetMode}
            setProgramsSheetMode={setProgramsSheetMode}
            newProgTitle={newProgTitle}
            setNewProgTitle={setNewProgTitle}
            newProgBadge={newProgBadge}
            setNewProgBadge={setNewProgBadge}
            newProgRawText={newProgRawText}
            setNewProgRawText={setNewProgRawText}
            pdfImportStatus={pdfImportStatus}
            setPdfImportStatus={setPdfImportStatus}
            parsedNewStats={parsedNewStats}
            handleSwitchProgram={handleSwitchProgram}
            handleDeleteProgram={handleDeleteProgram}
            handlePdfProgramUpload={handlePdfProgramUpload}
            handleProgramPhotoUpload={handleProgramPhotoUpload}
            handleSaveNewProgram={handleSaveNewProgram}
            exercises={exercises}
            onCreateStructuredProgram={(newProg) => {
              const exists = programs.some((p) => p.id === newProg.id);
              setPrograms((prev) =>
                exists ? prev.map((p) => (p.id === newProg.id ? newProg : p)) : [...prev, newProg]
              );
              setActiveProgramId(newProg.id);
              if (!exists) {
                setProgramPositions((prev) => ({ ...prev, [newProg.id]: { week: 1, dayIdx: 0 } }));
              }
              showToast(exists ? `Программа «${newProg.title}» обновлена` : `Программа «${newProg.title}» создана`, 3000);
            }}
            showToast={showToast}
            iosSettings={iosSettings}
          />
        </Suspense>
      )}
      {/* ================= BOTTOM SHEET: КАРТОЧКА РЕЦЕПТА ================= */}
      <BottomSheet
        isOpen={Boolean(activeRecipeSheet)}
        onClose={() => {
          setIsCookMode(false);
          setActiveRecipeSheet(null);
        }}
        title={activeRecipeSheet?.name || ''}
        subtitle={
          activeRecipeSheet
            ? isCookMode
              ? 'Режим «Готовлю» · Экран активен'
              : `${activeRecipeSheet.category} · ${activeRecipeSheet.portionNote}`
            : ''
        }
        hapticsEnabled={iosSettings.hapticsEnabled}
      >
        {activeRecipeSheet && (
          <div className="space-y-3.5 mt-1">
            {/* Cook Mode Native iOS Switch */}
            <div className="ic-grouped-section">
              <div className="ic-grouped-row flex items-center justify-between gap-3">
                <span className="text-xs font-medium luma-title inline-flex items-center gap-2">
                  <FlameIcon className="w-3.5 h-3.5 luma-muted" />
                  <span>Режим «Готовлю» (не гасить экран)</span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isCookMode}
                  onClick={() => {
                    NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                    setIsCookMode((v) => !v);
                  }}
                  className={`ic-ios-switch ${isCookMode ? 'is-on' : ''}`}
                >
                  <div className="ic-ios-switch-thumb" />
                </button>
              </div>
            </div>

            {!isCookMode && (
              <>
                {/* Tactile Precision Dial for Portion Scaling (0.5x — 3.0x) */}
                <Suspense fallback={<div className="h-16 rounded-2xl slate-well" />}>
                  <PrecisionDial
                    label="Масштаб порции"
                    value={recipePortionScale}
                    min={0.5}
                    max={3}
                    step={0.25}
                    unit="×"
                    onChange={setRecipePortionScale}
                    hapticsEnabled={iosSettings.hapticsEnabled}
                    soundEnabled={iosSettings.soundEffectsEnabled}
                  />
                </Suspense>

                {/* Rolling Odometer Macro Telemetry */}
                <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                  <div className="min-w-0 overflow-hidden p-2 sm:p-2.5 rounded-xl slate-well text-center">
                    <div className="text-[10px] luma-muted truncate">Ккал</div>
                    <div className="font-mono tabular text-sm font-bold ic-signal-text mt-0.5">
                      <AnimatedNumber value={Math.round(activeRecipeSheet.kcal * recipePortionScale)} />
                    </div>
                  </div>
                  <div className="min-w-0 overflow-hidden p-2 sm:p-2.5 rounded-xl slate-well text-center">
                    <div className="text-[10px] luma-muted truncate">Белки</div>
                    <div className="font-mono tabular text-sm font-bold luma-title mt-0.5">
                      <AnimatedNumber value={Math.round(activeRecipeSheet.p * recipePortionScale)} />
                      <span className="font-sans text-[10px] font-normal luma-muted ml-0.5">г</span>
                    </div>
                  </div>
                  <div className="min-w-0 overflow-hidden p-2 sm:p-2.5 rounded-xl slate-well text-center">
                    <div className="text-[10px] luma-muted truncate">Жиры</div>
                    <div className="font-mono tabular text-sm font-bold luma-title mt-0.5">
                      <AnimatedNumber value={Math.round(activeRecipeSheet.f * recipePortionScale)} />
                      <span className="font-sans text-[10px] font-normal luma-muted ml-0.5">г</span>
                    </div>
                  </div>
                  <div className="min-w-0 overflow-hidden p-2 sm:p-2.5 rounded-xl slate-well text-center">
                    <div className="text-[10px] luma-muted truncate">Углеводы</div>
                    <div className="font-mono tabular text-sm font-bold luma-title mt-0.5">
                      <AnimatedNumber value={Math.round(activeRecipeSheet.c * recipePortionScale)} />
                      <span className="font-sans text-[10px] font-normal luma-muted ml-0.5">г</span>
                    </div>
                  </div>
                </div>

                {activeRecipeSheet.video && (
                  <div className="rounded-2xl overflow-hidden bg-black">
                    <video
                      src={activeRecipeSheet.video}
                      controls
                      playsInline
                      preload="metadata"
                      className="w-full max-h-60 object-contain"
                    />
                  </div>
                )}
              </>
            )}

            {/* Interactive InsetGrouped Ingredient Checklist */}
            <div>
              <div className="flex items-center justify-between px-1 pb-1.5">
                <span className="ic-grouped-label !p-0">Ингредиенты</span>
                <button
                  type="button"
                  onClick={() => addRecipeIngredientsToShoppingList(activeRecipeSheet)}
                  className="text-[11px] font-medium luma-title hover:underline inline-flex items-center gap-1"
                >
                  <CartIcon className="w-3 h-3" />
                  <span>В покупки</span>
                </button>
              </div>
              <div className="ic-grouped-section">
                {activeRecipeSheet.ingredients.split(',').map((ing, i) => {
                  const cleanIng = ing.trim().replace(/\.$/, '');
                  if (!cleanIng) return null;
                  const isChecked = Boolean(checkedIngredients[`${activeRecipeSheet.id}-${i}`]);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => toggleIngredientCheck(activeRecipeSheet.id, i)}
                      className={`ic-grouped-row w-full text-left text-xs flex items-center gap-2.5 transition-opacity ${
                        isChecked ? 'opacity-45' : 'opacity-100'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                          isChecked ? 'bg-[var(--ic-accent)] text-[var(--ic-accent-fg)]' : 'border border-[var(--ic-card-active-border)]'
                        }`}
                      >
                        {isChecked && <CheckIcon className="w-2.5 h-2.5" />}
                      </span>
                      <span className={`ic-strike-text luma-title ${isChecked ? 'is-done' : ''}`}>
                        {scaleIngredientText(cleanIng, recipePortionScale)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Steps & Extracted Kitchen Timers */}
            <div className="ic-grouped-section p-3.5 text-xs space-y-2.5">
              <div className="text-[11px] font-medium uppercase tracking-wider luma-muted">
                Приготовление
              </div>
              <p
                className={
                  isCookMode
                    ? 'text-base luma-title leading-relaxed font-medium'
                    : 'luma-title opacity-85 leading-relaxed'
                }
              >
                {activeRecipeSheet.steps}
              </p>
              {(() => {
                const mins = extractCookMinutes(activeRecipeSheet.steps);
                if (mins.length === 0) return null;
                return (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {mins.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          startTimer(m * 60);
                          showToast(`Кухонный таймер на ${m} мин запущен ✓`);
                        }}
                        className="luma-surface-tile px-3 py-1.5 rounded-xl font-mono text-[11px] font-semibold inline-flex items-center gap-1.5 active:scale-95 transition-transform"
                      >
                        <ClockIcon className="w-3.5 h-3.5" />
                        <span>Таймер {m} мин</span>
                      </button>
                    ))}
                  </div>
                );
              })()}
            </div>

            <button
              type="button"
              onClick={() => {
                addMealToLog(activeRecipeSheet, recipePortionScale);
                setActiveRecipeSheet(null);
              }}
              className="luma-primary-btn w-full h-12 rounded-2xl text-xs font-semibold active:scale-[0.98] transition-transform"
            >
              Съел · +{Math.round(activeRecipeSheet.kcal * recipePortionScale)} ккал в дневник
            </button>
          </div>
        )}
      </BottomSheet>

      {/* ================= BOTTOM SHEET: НАСТРОЙКИ iOS & DYNAMIC ISLAND ================= */}
      {(hasOpenedSettingsSheet || isSettingsSheetOpen) && (
        <Suspense fallback={null}>
          <SettingsSheet
            isSettingsSheetOpen={isSettingsSheetOpen}
            setIsSettingsSheetOpen={setIsSettingsSheetOpen}
            isNativeApp={isNativeApp}
            visualTheme={visualTheme}
            setVisualTheme={setVisualTheme}
            accentPreset={accentPreset}
            setAccentPreset={setAccentPreset}
            iosSettings={iosSettings}
            setIosSettings={setIosSettings}
            snapshots={snapshots}
            handleExportBackup={handleExportBackup}
            handleExportEncryptedBackup={handleExportEncryptedBackup}
            onOpenCycleReport={handleOpenCycleReport}
            onExportCycleCsv={handleExportCycleCsv}
            handleImportBackup={handleImportBackup}
            applyBackupPayload={applyBackupPayload}
          />
        </Suspense>
      )}
      {/* ================= BOTTOM SHEET: ПРОВЕРКА КБЖУ ПО ФОТО (AI) ================= */}
      <BottomSheet
        isOpen={Boolean(pendingAiMeal)}
        onClose={() => setPendingAiMeal(null)}
        title="Проверка блюда по фото"
        subtitle="При необходимости подправь граммовку или КБЖУ перед записью"
        hapticsEnabled={iosSettings.hapticsEnabled}
      >
        {pendingAiMeal && (
          <div className="space-y-3 mt-2 text-xs">
            <div>
              <label className="text-[10px] uppercase tracking-wider luma-muted block mb-1">Название блюда</label>
              <input
                type="text"
                value={pendingAiMeal.name}
                onChange={(e) =>
                  setPendingAiMeal((prev) =>
                    prev ? { ...prev, name: sanitizePlainText(e.target.value, 80) } : null
                  )
                }
                className="w-full slate-well border border-[var(--ic-card-border)] rounded-xl px-3 py-2 text-xs luma-title focus:outline-none"
              />
            </div>

            {/* Quick Portion Multiplier Slider (0.5x - 2.0x) */}
            {aiBaseMeal && (
              <div className="slate-well rounded-xl p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-semibold luma-muted">Размер порции</span>
                  <div className="flex items-center gap-1">
                    {[0.5, 0.75, 1, 1.25, 1.5, 2].map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => {
                          NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                          setAiPortionScale(sc);
                          setPendingAiMeal((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  kcal: Math.round(aiBaseMeal.kcal * sc),
                                  p: Math.round(aiBaseMeal.p * sc),
                                  f: Math.round(aiBaseMeal.f * sc),
                                  c: Math.round(aiBaseMeal.c * sc),
                                }
                              : null
                          );
                        }}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold ${
                          aiPortionScale === sc ? 'luma-primary-btn' : 'luma-surface-tile luma-muted'
                        }`}
                      >
                        {sc}×
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-4 gap-2">
              {(
                [
                  { key: 'kcal', label: 'Ккал', max: 3500 },
                  { key: 'p', label: 'Белки (г)', max: 250 },
                  { key: 'f', label: 'Жиры (г)', max: 250 },
                  { key: 'c', label: 'Углев. (г)', max: 400 },
                ] as const
              ).map((field) => (
                <div key={field.key} className="p-2 rounded-xl slate-well">
                  <div className="text-[10px] luma-muted">{field.label}</div>
                  <DraftNumberInput
                    allowDecimal={false}
                    integer
                    min={0}
                    max={field.max}
                    fallback={0}
                    value={pendingAiMeal[field.key]}
                    onCommit={(val) => {
                      setPendingAiMeal((prev) => (prev ? { ...prev, [field.key]: val } : null));
                    }}
                    className="w-full mt-1 bg-transparent font-mono font-bold text-base ic-signal-text focus:outline-none"
                  />
                </div>
              ))}
            </div>

            {pendingAiMeal.ingredients && (
              <div className="p-2.5 rounded-xl slate-well text-[11px] luma-muted">
                <span className="luma-muted">Состав: </span>
                {pendingAiMeal.ingredients}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={() => setPendingAiMeal(null)}
                className="py-3 rounded-xl luma-surface-tile luma-title font-bold active:scale-95"
              >
                Отмена
              </button>
              <button
                onClick={() => {
                  const cleanName = sanitizePlainText(pendingAiMeal.name, 80) || 'Блюдо по фото';
                  const finalMeal: MealTemplate = { ...pendingAiMeal, name: cleanName };
                  addMealToLog(finalMeal, 1);
                  setPendingAiMeal(null);
                  NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                  showToast(`Добавлено: ${finalMeal.name} (${finalMeal.kcal} ккал)`);
                }}
                className="py-3 rounded-xl luma-primary-btn font-extrabold active:scale-95"
              >
                В дневник
              </button>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* ================= BOTTOM SHEET: ОБЛАКО & CO-OP REALTIME ================= */}
      {(hasOpenedCloudSheet || isCloudSheetOpen) && (
        <Suspense fallback={null}>
          <CloudCoopSheet
            isCloudSheetOpen={isCloudSheetOpen}
            setIsCloudSheetOpen={setIsCloudSheetOpen}
            cloudAccount={cloudAccount}
            setCloudAccount={setCloudAccount}
            cloudStatus={cloudStatus}
            setCloudStatus={setCloudStatus}
            syncCode={syncCode}
            setSyncCode={setSyncCode}
            userProfile={userProfile}
            setUserProfile={setUserProfile}
            coopRoomCode={coopRoomCode}
            setCoopRoomCode={setCoopRoomCode}
            isInLiveRoom={isInLiveRoom}
            livePeers={livePeers}
            liveRoomRef={liveRoomRef}
            handleToggleLiveRoom={handleToggleLiveRoom}
            buildCurrentPayload={buildCurrentPayload}
            applyBackupPayload={applyBackupPayload}
            workoutSessions={workoutSessions}
            sbdTotal={sbdTotal}
            dayTonnage={dayTonnage}
            iosSettings={iosSettings}
            showToast={showToast}
          />
        </Suspense>
      )}
      {/* ================= BOTTOM SHEET: НАВИГАТОР ТРЕНИРОВКИ ================= */}
      {isDaySelectorSheetOpen && (
        <Suspense fallback={null}>
          <WorkoutNavigatorSheet
            isOpen={isDaySelectorSheetOpen}
            onClose={() => setIsDaySelectorSheetOpen(false)}
            activeProgram={activeProgram}
            programsCount={programs.length}
            weekObj={weekObj}
            selectedDayIdx={selectedDayIdx}
            setSelectedWeek={setSelectedWeek}
            setSelectedDayIdx={setSelectedDayIdx}
            readinessShift={readinessShift}
            setReadinessShift={setReadinessShift}
            readinessOptions={readinessOptions}
            activeReadinessIdx={activeReadinessIdx}
            onOpenPrograms={(mode) => {
              setProgramsSheetMode(mode);
              setIsProgramsSheetOpen(true);
            }}
            iosSettings={iosSettings}
          />
        </Suspense>
      )}

      {/* ================= BOTTOM SHEET: 3D WEBGL ШТАНГА ================= */}
      <BottomSheet
        isOpen={isBarbellSheetOpen}
        onClose={() => setIsBarbellSheetOpen(false)}
        title="3D-сборка штанги"
        subtitle={activePlateTarget ? activePlateTarget.title : 'Выбери рабочий вес'}
        hapticsEnabled={iosSettings.hapticsEnabled}
      >
        <div className="mt-2">
          {isBarbellSheetOpen && activePlateTarget ? (
            <ErrorBoundary moduleName="3D-штанга" compact>
              <Suspense
                fallback={
                  <div className="p-8 text-center text-xs font-mono luma-muted slate-well rounded-2xl">
                    Загрузка 3D-сцены...
                  </div>
                }
              >
                <BarbellWebGL3D
                  targetWeight={activePlateTarget.weight}
                  barbellWeight={activePlateTarget.barbell}
                  title={activePlateTarget.title}
                  hapticsEnabled={iosSettings.hapticsEnabled}
                  soundEnabled={iosSettings.soundEffectsEnabled}
                  gender={userProfile.gender}
                  embedded
                />
              </Suspense>
            </ErrorBoundary>
          ) : (
            <div className="p-6 text-center text-xs luma-muted slate-well rounded-2xl">
              В сегодняшнем дне нет упражнений со штангой от 20 кг.
            </div>
          )}
        </div>
      </BottomSheet>

      {/* ================= NATIVE iOS CONFIRMATION & PROMPT SHEETS ================= */}
      <SystemDialogs
        confirmDialog={confirmDialog}
        setConfirmDialog={setConfirmDialog}
        promptDialog={promptDialog}
        setPromptDialog={setPromptDialog}
        hapticsEnabled={iosSettings.hapticsEnabled}
      />

      {/* ================= BOTTOM SHEET: БЫСТРЫЙ ПРОФИЛЬ АТЛЕТА ================= */}
      <BottomSheet
        isOpen={isProfileSheetOpen}
        onClose={() => {
          setIsAvatarMenuOpen(false);
          setShowAvatarColorPicker(false);
          setUserProfile((p) => ({ ...p, onboarded: true }));
          setIsProfileSheetOpen(false);
        }}
        title={userProfile.onboarded ? 'Профиль' : 'Добро пожаловать в IRON CORE'}
        subtitle={[
          'Атлет',
          nutritionLog.bodyweight > 0 ? `${nutritionLog.bodyweight} кг` : null,
          dotsScore > 0 ? `DOTS ${Math.round(dotsScore)}` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
        hapticsEnabled={iosSettings.hapticsEnabled}
      >
        <div className="space-y-4 mt-2 text-xs">
          {/* Hidden Custom Avatar Picker */}
          <input
            ref={avatarFileInputRef}
            type="file"
            accept="image/*"
            onChange={handleCustomAvatarSelect}
            className="hidden"
          />

          {/* Unified Hero Profile Card: Interactive Avatar + Name (+ conditional color swatches) */}
          <div className="rounded-2xl slate-well divide-y divide-[var(--ic-divider)]">
            <div className="p-4 flex items-center gap-4">
              <div ref={avatarMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setIsAvatarMenuOpen((v) => !v);
                  }}
                  aria-expanded={isAvatarMenuOpen}
                  aria-haspopup="menu"
                  aria-label="Действия с аватаром"
                  className="relative w-[72px] h-[72px] rounded-[20px] shrink-0 active:scale-95 transition-transform group block"
                >
                  {resolvedAvatarSrc ? (
                    <img
                      src={resolvedAvatarSrc}
                      alt={userProfile.name}
                      className="w-full h-full rounded-[20px] object-cover shadow-md"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div
                      className={`w-full h-full rounded-[20px] font-mono text-2xl font-extrabold flex items-center justify-center shadow-md ${
                        (AVATAR_COLORS.find((c) => c.id === userProfile.avatarColor) || AVATAR_COLORS[0]).bg
                      } ${(AVATAR_COLORS.find((c) => c.id === userProfile.avatarColor) || AVATAR_COLORS[0]).text}`}
                    >
                      {(userProfile.name.trim().charAt(0) || 'А').toUpperCase()}
                    </div>
                  )}
                  <span
                    className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[var(--ic-card-solid)] border border-[var(--ic-card-active-border)] flex items-center justify-center text-[var(--ic-ink)] shadow-md"
                    aria-hidden="true"
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                      <circle cx="12" cy="13" r="4" />
                    </svg>
                  </span>
                </button>

                {isAvatarMenuOpen && (
                  <div
                    role="menu"
                    className="absolute left-0 top-[calc(100%+8px)] z-40 w-48 rounded-2xl bg-[var(--ic-card-solid)] border border-[var(--ic-card-border)] shadow-xl py-1 overflow-hidden divide-y divide-[var(--ic-divider)]"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                        setIsAvatarMenuOpen(false);
                        avatarFileInputRef.current?.click();
                      }}
                      className="w-full min-h-[44px] px-3.5 flex items-center gap-2.5 text-left text-[13px] font-medium luma-title hover:bg-[var(--ic-accent-soft)] transition-colors"
                    >
                      <span>{userProfile.avatarDataUrl ? 'Сменить фото' : 'Загрузить фото'}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                        setIsAvatarMenuOpen(false);
                        setShowAvatarColorPicker((v) => !v);
                      }}
                      className="w-full min-h-[44px] px-3.5 flex items-center gap-2.5 text-left text-[13px] font-medium luma-title hover:bg-[var(--ic-accent-soft)] transition-colors"
                    >
                      <span>Цвет аватара</span>
                    </button>
                    {userProfile.avatarDataUrl && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                          setIsAvatarMenuOpen(false);
                          setUserProfile((p) => ({ ...p, avatarDataUrl: undefined }));
                          showToast('Своё фото удалено', 1800);
                        }}
                        className="w-full min-h-[44px] px-3.5 flex items-center gap-2.5 text-left text-[13px] font-medium text-[var(--ic-status-danger-ink)] hover:bg-[var(--ic-status-danger-bg)] transition-colors"
                      >
                        <span>Удалить фото</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <label className="text-[10px] uppercase tracking-[0.12em] luma-muted block mb-1.5">
                  Имя или ник
                </label>
                <input
                  type="text"
                  value={userProfile.name}
                  onChange={(e) => setUserProfile((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Например: Максим"
                  className="w-full min-h-[44px] rounded-xl bg-[var(--ic-card-bg)] px-3.5 py-2 text-[16px] font-bold luma-title focus:outline-none focus:ring-1 focus:ring-[var(--ic-accent-border)]"
                />
              </div>
            </div>

            {(!userProfile.avatarDataUrl || showAvatarColorPicker) && (
              <div className="px-4 py-3 flex items-center justify-between gap-2">
                <span className="text-[11px] luma-muted">Цвет аватара</span>
                <div className="flex items-center gap-2">
                  {AVATAR_COLORS.map((col) => (
                    <button
                      key={col.id}
                      type="button"
                      aria-label={`Цвет аватара ${col.id}`}
                      onClick={() => {
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                        setUserProfile((p) => ({ ...p, avatarColor: col.id }));
                      }}
                      style={{ backgroundColor: col.hex }}
                      className={`w-7 h-7 rounded-full transition-transform active:scale-90 ${
                        userProfile.avatarColor === col.id
                          ? 'ring-2 ring-[var(--ic-ink)] ring-offset-2 ring-offset-[var(--ic-well-bg)] scale-110'
                          : 'opacity-70'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Grouped iOS Cloud Account + Personal Cloud Code */}
          <div className="rounded-2xl slate-well divide-y divide-[var(--ic-divider)] overflow-hidden">
            <div className="p-3.5 space-y-2.5">
              {cloudAccount && !cloudAccount.isAnonymous ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1.5 mb-0.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--ic-status-done-ink)]" />
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--ic-status-done-ink)] font-semibold">
                        {cloudAccount.provider === 'google'
                          ? 'Google'
                          : cloudAccount.provider === 'apple'
                            ? 'Apple'
                            : 'Облако'}
                      </span>
                    </div>
                    <div className="text-[13px] font-semibold luma-title truncate">
                      {cloudAccount.email || cloudAccount.fullName || 'Аккаунт подключён'}
                    </div>
                    <div className="text-[10px] luma-muted mt-0.5">
                      {formatCloudSyncLabel(cloudSyncState, lastCloudSyncAt)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={manualSyncing || profileAuthLoading !== null}
                      onClick={() => void handleManualAccountSync()}
                      title="Синхронизировать сейчас"
                      aria-label="Синхронизировать сейчас"
                      className="ic-tactile min-w-[44px] min-h-[44px] px-2.5 rounded-xl bg-[var(--ic-card-bg)] text-[12px] font-medium luma-title flex items-center justify-center disabled:opacity-50"
                    >
                      {manualSyncing ? (
                        <span className="font-mono">...</span>
                      ) : (
                        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                          <path d="M3 3v5h5" />
                          <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                          <path d="M16 16h5v5" />
                        </svg>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={profileAuthLoading !== null}
                      onClick={async () => {
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                        setProfileAuthLoading('signout');
                        setProfileAuthMsg(null);
                        await signOutCloudAccount();
                        setCloudAccount(null);
                        setProfileAuthLoading(null);
                        setProfileAuthMsg({ ok: true, text: 'Вы вышли из аккаунта. Локальные данные сохранены.' });
                      }}
                      className="ic-tactile min-h-[44px] px-3.5 rounded-xl bg-[var(--ic-card-bg)] text-[12px] font-medium luma-muted hover:text-[var(--ic-ink)] disabled:opacity-50"
                    >
                      {profileAuthLoading === 'signout' ? '...' : 'Выйти'}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--ic-ink-muted)] opacity-60" />
                      <span className="font-semibold text-[13px] luma-title">Гостевой режим</span>
                    </div>
                    <div className="text-[11px] luma-muted mt-0.5">
                      Войди, чтобы синхронизировать прогресс между устройствами
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <button
                      type="button"
                      disabled={profileAuthLoading !== null}
                      onClick={async () => {
                        NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                        setProfileAuthMsg(null);
                        setProfileAuthLoading('google');
                        const res = await signInWithOAuthProvider('google');
                        if (!res.ok) {
                          setProfileAuthLoading(null);
                          setProfileAuthMsg({ ok: false, text: res.message || 'Не удалось войти через Google' });
                        }
                      }}
                      className="ic-tactile min-h-[44px] rounded-xl bg-white text-[#0b0c0f] font-semibold text-[13px] flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
                    >
                      <svg className="w-[15px] h-[15px]" viewBox="0 0 24 24" aria-hidden="true">
                        <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
                        <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
                        <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
                      </svg>
                      <span>{profileAuthLoading === 'google' ? 'Google...' : 'Google'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={profileAuthLoading !== null}
                      onClick={async () => {
                        if (!APPLE_AUTH_ENABLED) {
                          NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                          setProfileAuthMsg({
                            ok: true,
                            text: 'Вход через Apple находится на подключении. Пока используй Google.',
                          });
                          return;
                        }
                        NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                        setProfileAuthMsg(null);
                        setProfileAuthLoading('apple');
                        const res = await signInWithOAuthProvider('apple');
                        if (!res.ok) {
                          setProfileAuthLoading(null);
                          setProfileAuthMsg({ ok: false, text: res.message || 'Не удалось войти через Apple' });
                        }
                      }}
                      className={`ic-tactile min-h-[44px] rounded-xl font-semibold text-[13px] flex items-center justify-center gap-1.5 disabled:opacity-60 ${
                        APPLE_AUTH_ENABLED
                          ? 'bg-[var(--ic-card-bg)] luma-title'
                          : 'bg-[var(--ic-card-bg)] luma-muted opacity-85'
                      }`}
                    >
                      <svg className="w-[15px] h-[15px] -mt-[1px]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
                      </svg>
                      <span>{profileAuthLoading === 'apple' ? 'Apple...' : 'Apple'}</span>
                      {!APPLE_AUTH_ENABLED && (
                        <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded-full bg-[var(--ic-well-bg)]">
                          Скоро
                        </span>
                      )}
                    </button>
                  </div>
                </>
              )}

              {profileAuthMsg && (
                <div
                  className={`px-3 py-2 rounded-xl text-[11px] leading-snug ${
                    profileAuthMsg.ok
                      ? 'bg-[var(--ic-status-done-bg)] text-[var(--ic-status-done-ink)]'
                      : 'bg-[var(--ic-status-danger-bg)] text-[var(--ic-status-danger-ink)]'
                  }`}
                >
                  {profileAuthMsg.text}
                </div>
              )}
            </div>

            {/* Personal Cloud Code Row */}
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wider luma-muted">Личный код облака</div>
                <div className="font-mono tabular text-[13px] font-bold ic-signal-text mt-0.5 truncate">{syncCode}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                  if (navigator.clipboard) {
                    void navigator.clipboard.writeText(syncCode).catch(() => {});
                  }
                  setSyncCodeCopied(true);
                  if (syncCodeCopiedTimerRef.current !== null) {
                    window.clearTimeout(syncCodeCopiedTimerRef.current);
                  }
                  syncCodeCopiedTimerRef.current = window.setTimeout(() => {
                    setSyncCodeCopied(false);
                    syncCodeCopiedTimerRef.current = null;
                  }, 2000);
                }}
                className={`ic-tactile min-h-[44px] px-3.5 rounded-xl font-mono text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                  syncCodeCopied
                    ? 'bg-[var(--ic-accent-soft)] border border-[var(--ic-accent-border)] text-[var(--ic-ink)]'
                    : 'bg-[var(--ic-card-bg)] luma-title'
                }`}
              >
                {syncCodeCopied ? 'Скопировано' : 'Копировать'}
              </button>
            </div>
          </div>

          {/* Gender (with DOTS badge) & Bodyweight (with -0.5/+0.5 steppers) */}
          <div className="rounded-2xl slate-well divide-y divide-[var(--ic-divider)] overflow-hidden">
            <div className="p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-wider luma-muted">Пол</span>
                {dotsScore > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[var(--ic-accent-soft)] border border-[var(--ic-accent-border)] font-mono tabular text-[10px] font-semibold luma-title">
                    DOTS {Math.round(dotsScore)}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setUserProfile((p) => ({ ...p, gender: 'male' }));
                  }}
                  className={`ic-tactile min-h-[44px] rounded-xl font-semibold text-[13px] transition-colors ${
                    userProfile.gender === 'male'
                      ? 'bg-[var(--ic-accent-soft)] border border-[var(--ic-accent-border)] text-[var(--ic-ink)]'
                      : 'bg-[var(--ic-card-bg)] luma-muted'
                  }`}
                >
                  Муж
                </button>
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setUserProfile((p) => ({ ...p, gender: 'female' }));
                  }}
                  className={`ic-tactile min-h-[44px] rounded-xl font-semibold text-[13px] transition-colors ${
                    userProfile.gender === 'female'
                      ? 'bg-[var(--ic-accent-soft)] border border-[var(--ic-accent-border)] text-[var(--ic-ink)]'
                      : 'bg-[var(--ic-card-bg)] luma-muted'
                  }`}
                >
                  Жен
                </button>
              </div>
            </div>

            <div className="p-3.5 flex items-center justify-between gap-3">
              <span className="text-[11px] uppercase tracking-wider luma-muted shrink-0">Вес тела</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Уменьшить вес на 0.5 кг"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setNutritionLog((prev) => ({
                      ...prev,
                      bodyweight: Math.max(0, Math.round(((prev.bodyweight || 0) - 0.5) * 10) / 10),
                    }));
                  }}
                  className="ic-tactile min-w-[44px] min-h-[44px] rounded-xl bg-[var(--ic-card-bg)] font-mono text-[13px] font-bold luma-title flex items-center justify-center"
                >
                  -0.5
                </button>
                <div className="flex items-baseline justify-center gap-1 bg-[var(--ic-card-bg)] rounded-xl px-2.5 min-h-[44px] min-w-[82px]">
                  <DraftNumberInput
                    allowDecimal
                    min={0}
                    max={300}
                    fallback={nutritionLog.bodyweight || 0}
                    aria-label="Вес тела в килограммах"
                    value={nutritionLog.bodyweight || null}
                    onEmptyBlur={() =>
                      setNutritionLog((prev) => ({
                        ...prev,
                        bodyweight: 0,
                      }))
                    }
                    onCommit={(val) =>
                      setNutritionLog((prev) => ({
                        ...prev,
                        bodyweight: val,
                      }))
                    }
                    className="w-12 text-center bg-transparent font-mono text-[16px] font-bold luma-title focus:outline-none py-2.5"
                  />
                  <span className="font-mono text-[11px] luma-muted">кг</span>
                </div>
                <button
                  type="button"
                  aria-label="Увеличить вес на 0.5 кг"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setNutritionLog((prev) => ({
                      ...prev,
                      bodyweight: Math.round(((prev.bodyweight || 0) + 0.5) * 10) / 10,
                    }));
                  }}
                  className="ic-tactile min-w-[44px] min-h-[44px] rounded-xl bg-[var(--ic-card-bg)] font-mono text-[13px] font-bold luma-title flex items-center justify-center"
                >
                  +0.5
                </button>
              </div>
            </div>
          </div>

          {/* Sticky Footer with smooth gradient */}
          <div
            className="sticky bottom-0 z-20 -mx-5 px-5 pt-6 pb-[max(0.75rem,env(safe-area-inset-bottom))] -mb-[max(1.75rem,calc(1.25rem+env(safe-area-inset-bottom)))] pointer-events-none"
            style={{ background: 'linear-gradient(to top, var(--ic-sheet-bg) 68%, transparent)' }}
          >
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                const cleanName = sanitizePlainText(userProfile.name, 32) || 'Атлет';
                setUserProfile((p) =>
                  sanitizeUserProfile({ ...p, name: cleanName, onboarded: true }, syncCode)
                );
                setIsAvatarMenuOpen(false);
                setShowAvatarColorPicker(false);
                setIsProfileSheetOpen(false);
                showToast(`Профиль «${cleanName}» сохранён`);
              }}
              className="pointer-events-auto ic-tactile w-full min-h-[48px] py-3.5 rounded-xl luma-primary-btn text-[14px] font-extrabold shadow-lg"
            >
              {userProfile.onboarded ? 'Сохранить профиль' : 'Начать тренировки'}
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* ================= BOTTOM SHEET: БЫСТРАЯ ЗАПИСЬ КБЖУ ================= */}
      {isQuickAddMealOpen && (
        <Suspense fallback={null}>
          <QuickAddMealSheet
            isOpen={isQuickAddMealOpen}
            onClose={() => setIsQuickAddMealOpen(false)}
            initialSlot={quickAddInitialSlot}
            mealTemplates={mealTemplates}
            nutritionDays={nutritionDays}
            onLogMeal={(meal, scale, slot) => addMealToLog(meal, scale, slot)}
            onAddCustomMeal={handleAddQuickMeal}
            hapticsEnabled={iosSettings.hapticsEnabled}
            onUploadFoodPhoto={handleFoodPhotoUpload}
            aiFoodLoading={aiFoodLoading}
          />
        </Suspense>
      )}

      {/* ================= BOTTOM SHEET: ДОБАВИТЬ СВОЙ РЕЦЕПТ ================= */}
      <BottomSheet
        isOpen={isAddRecipeSheetOpen}
        onClose={() => setIsAddRecipeSheetOpen(false)}
        title="Новый свой рецепт"
        subtitle="Сохранится в твою базу рецептов"
        hapticsEnabled={iosSettings.hapticsEnabled}
      >
        <div className="space-y-3 mt-2 text-xs">
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="text-[10px] luma-muted block mb-1">Название блюда:</label>
              <input
                type="text"
                placeholder="Напр. Банановые панкейки"
                value={customRecName}
                onChange={(e) => setCustomRecName(e.target.value)}
                className="w-full slate-well rounded-xl px-3 py-2 text-xs luma-title focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] luma-muted block mb-1">Категория:</label>
              <IOSPopoverSelect
                value={customRecCat}
                onChange={(val) => setCustomRecCat(val)}
                options={['Завтрак', 'Обед', 'Ужин', 'Десерты', 'Салаты', 'Выпечка'].map((c) => ({
                  value: c,
                  label: c,
                }))}
                hapticsEnabled={iosSettings.hapticsEnabled}
                soundEnabled={iosSettings.soundEffectsEnabled}
                menuMinWidth={160}
                ariaLabel="Категория рецепта"
                className="w-full slate-well rounded-xl px-3 py-2 text-xs font-medium luma-title"
              />
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2">
            <div className="slate-well rounded-xl p-2">
              <span className="text-[10px] luma-muted block">Ккал</span>
              <input
                type="text"
                inputMode="numeric"
                value={customRecKcal}
                onChange={(e) => setCustomRecKcal(sanitizeNumericDraft(e.target.value, false))}
                className="w-full bg-transparent font-mono tabular-nums text-base font-bold text-amber-300 focus:outline-none"
              />
            </div>
            <div className="slate-well rounded-xl p-2">
              <span className="text-[10px] luma-muted block">Белки</span>
              <input
                type="text"
                inputMode="decimal"
                value={customRecP}
                onChange={(e) => setCustomRecP(sanitizeNumericDraft(e.target.value, true))}
                className="w-full bg-transparent font-mono tabular-nums text-base font-bold text-teal-300 focus:outline-none"
              />
            </div>
            <div className="slate-well rounded-xl p-2">
              <span className="text-[10px] luma-muted block">Жиры</span>
              <input
                type="text"
                inputMode="decimal"
                value={customRecF}
                onChange={(e) => setCustomRecF(sanitizeNumericDraft(e.target.value, true))}
                className="w-full bg-transparent font-mono tabular-nums text-base font-bold luma-title focus:outline-none"
              />
            </div>
            <div className="slate-well rounded-xl p-2">
              <span className="text-[10px] luma-muted block">Углев.</span>
              <input
                type="text"
                inputMode="decimal"
                value={customRecC}
                onChange={(e) => setCustomRecC(sanitizeNumericDraft(e.target.value, true))}
                className="w-full bg-transparent font-mono tabular-nums text-base font-bold ic-signal-text focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="text-[10px] luma-muted block mb-1">Ингредиенты (через запятую):</label>
            <textarea
              rows={2}
              placeholder="Банан — 100 г, яйцо — 2 шт., овсянка — 40 г"
              value={customRecIng}
              onChange={(e) => setCustomRecIng(e.target.value)}
              className="w-full slate-well rounded-xl p-2.5 text-xs luma-title focus:outline-none"
            />
          </div>

          <div>
            <label className="text-[10px] luma-muted block mb-1">Приготовление:</label>
            <textarea
              rows={2}
              placeholder="Смешать и жарить по 3 минуты с каждой стороны."
              value={customRecSteps}
              onChange={(e) => setCustomRecSteps(e.target.value)}
              className="w-full slate-well rounded-xl p-2.5 text-xs luma-title focus:outline-none"
            />
          </div>

          <button
            disabled={!customRecName.trim()}
            onClick={handleSaveCustomRecipe}
            className="ic-tactile w-full py-3.5 rounded-xl luma-primary-btn disabled:opacity-40 text-xs font-semibold"
          >
            Сохранить рецепт
          </button>
        </div>
      </BottomSheet>

      {/* ================= BOTTOM SHEET: ДНЕВНИК ТРЕНИРОВКИ ПО ДАТЕ (HEATMAP) ================= */}
      {selectedHistoryDate && (
        <Suspense fallback={null}>
          <HistoryDateSheet
            selectedHistoryDate={selectedHistoryDate}
            onClose={() => setSelectedHistoryDate(null)}
            workoutSessions={workoutSessions}
            hapticsEnabled={iosSettings.hapticsEnabled}
          />
        </Suspense>
      )}

      {/* ================= BOTTOM SHEET: ИТОГИ ТРЕНИРОВКИ (SUMMARY) ================= */}
      <BottomSheet
        isOpen={isWorkoutSummaryOpen}
        onClose={() => setIsWorkoutSummaryOpen(false)}
        title="Тренировка закрыта"
        subtitle={isFreestyleMode ? 'Свободная тренировка' : `${activeProgram.title} · ${dayObj.title}`}
        hapticsEnabled={iosSettings.hapticsEnabled}
      >
        <div className="space-y-4 mt-2">
          {sessionPrHit && (
            <div className="p-3.5 rounded-2xl bg-[var(--ic-accent-soft)] border border-[var(--ic-accent-border)] flex items-center justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-widest ic-signal-text font-bold">
                  Новый расчётный рекорд · PR
                </div>
                <div className="text-sm font-bold luma-title mt-0.5">{sessionPrHit.name}</div>
              </div>
              <div className="text-right font-mono tabular shrink-0">
                <div className="text-base font-extrabold ic-signal-text">{sessionPrHit.est1RM} кг</div>
                <div className="text-[10px] luma-muted">было {sessionPrHit.prev1RM} кг</div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-4 rounded-2xl slate-well">
              <div className="text-[10px] font-mono uppercase tracking-wider luma-muted">Общий тоннаж</div>
              <div className="font-mono tabular text-2xl font-extrabold luma-title mt-1">
                <AnimatedNumber value={dayTonnage} /> <span className="text-xs luma-muted">кг</span>
              </div>
              {tonnageDelta && (
                <div className="font-mono text-[11px] font-bold ic-signal-text mt-1">
                  {tonnageDelta.diff >= 0 ? `+${tonnageDelta.diff} кг` : `${tonnageDelta.diff} кг`} (
                  {tonnageDelta.pct >= 0 ? `+${tonnageDelta.pct}%` : `${tonnageDelta.pct}%`}) к прошл.
                </div>
              )}
            </div>

            <div className="p-4 rounded-2xl slate-well">
              <div className="text-[10px] font-mono uppercase tracking-wider luma-muted">Подходы</div>
              <div className="font-mono tabular text-2xl font-extrabold text-emerald-300 mt-1">
                {completedSetsCount}/{flatDaySets.length}
              </div>
              <div className="font-mono text-[11px] luma-muted mt-1">
                {flatDaySets.length > 0 ? Math.round((completedSetsCount / flatDaySets.length) * 100) : 100}% плана
              </div>
            </div>
          </div>

          {/* Post-Workout AI Debrief */}
          <div className="p-3.5 rounded-2xl slate-well space-y-2 border border-white/[0.07]">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-widest ic-signal-text font-bold">
                Разбор тренировки · Debrief
              </span>
              <span className="font-mono text-[10px] luma-muted">
                Восст. {workoutDebrief.recoveryHours}
              </span>
            </div>
            <p className="text-xs luma-title leading-relaxed">
              Пиковая нагрузка: <span className="font-bold luma-title">{workoutDebrief.peakName}</span>
              {workoutDebrief.peakPct > 0 ? ` (${workoutDebrief.peakPct}%)` : ''}.
              {tonnageDelta
                ? tonnageDelta.diff >= 0
                  ? ` Объём вырос на +${tonnageDelta.diff} кг к прошлой сессии.`
                  : ` Объём на ${Math.abs(tonnageDelta.diff)} кг ниже прошлой сессии — хорошая разгрузка.`
                : ' Отличная база для прогрессии на следующей неделе.'}
            </p>
          </div>

          <button
            onClick={() => void handleShareWorkout()}
            className="w-full py-3.5 rounded-xl luma-primary-btn text-xs font-extrabold flex items-center justify-center gap-2 active:scale-95 transition-transform"
          >
            <ShareIcon className="w-4 h-4" />
            <span>Сохранить PNG-карточку итогов</span>
          </button>

          <button
            onClick={() => setIsWorkoutSummaryOpen(false)}
            className="w-full py-2.5 rounded-xl slate-well text-xs font-semibold luma-muted active:scale-95 transition-transform"
          >
            Готово
          </button>
        </div>
      </BottomSheet>

      {/* ================= MINIMAL CONTEXTUAL PILL (ONLY WHEN VOICE ACTIVE OR WORKOUT DONE) ================= */}
      {activeTab === 'workout' && (voiceActive || (!nextPendingSet && completedSetsCount > 0)) && (
        <div className="fixed bottom-[calc(5.25rem+var(--sab))] left-0 right-0 px-4 z-40 pointer-events-none">
          <div className="max-w-xl mx-auto pointer-events-auto space-y-1.5">
            {voiceActive && (
              <div className="px-3.5 py-2 rounded-full bg-rose-500/20 border border-rose-400/40 backdrop-blur-md flex items-center justify-between gap-2 text-[11px] font-mono text-rose-200">
                <span className="truncate inline-flex items-center gap-1.5">
                  <MicIcon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {voiceLastPhrase ? `«${voiceLastPhrase}»` : 'Слушаю: «Готово», «Легко», «Таймер 3»'}
                  </span>
                </span>
                <button onClick={handleToggleVoiceCoach} className="shrink-0 text-rose-100 underline">
                  Стоп
                </button>
              </div>
            )}
            {!nextPendingSet && completedSetsCount > 0 && (
              <button
                onClick={() => {
                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                  setIsWorkoutSummaryOpen(true);
                }}
                className="w-full ios-glass-card rounded-full py-2.5 px-4 flex items-center justify-between gap-2 text-xs font-semibold text-emerald-400 active:scale-[0.98] transition-transform"
              >
                <span>Тренировка закрыта · {dayTonnage} кг</span>
                <span className="luma-primary-btn px-3 py-1 rounded-full font-semibold text-[11px]">
                  Итоги
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* ================= BOTTOM EDGE FADE MASK ================= */}
      <div
        aria-hidden="true"
        className="ic-bottom-fade-cap fixed bottom-0 left-0 right-0 h-28 z-30 pointer-events-none"
      />

      {/* ================= INTERACTIVE iOS 18 DRAGGABLE FLOATING DOCK ================= */}
      <FloatingTabDock
        tabs={tabsList}
        activeTab={activeTab}
        onSelectTab={(nextTab, dir) => {
          navigateToTab(nextTab, dir);
        }}
        hapticsEnabled={iosSettings.hapticsEnabled}
        soundEnabled={iosSettings.soundEffectsEnabled}
      />
    </div>
  );
}
