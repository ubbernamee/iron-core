import React, { useMemo, useState } from 'react';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { BottomSheet } from '../../components/BottomSheet';
import { BoltIcon, DownloadIcon, FlameIcon, TrophyIcon, UploadIcon, UsersIcon } from '../../components/Icons';
import { NativeiOSBridge } from '../../engine/iosBridge';
import {
  CloudAccountInfo,
  isCloudConfigured,
  LiveGymPeerState,
  pullBackupFromCloud,
  pushBackupToCloud,
  sendCloudEmailLink,
  signOutCloudAccount,
} from '../../services/cloudSync';
import { FullBackupPayload, IOSSettings, WorkoutSessionRecord } from '../../types';
import { coopStore, useCoopStore } from '../../stores/coopStore';
import {
  generateUniqueSyncCode,
  getPeerAvatarStyle,
  type UserProfile,
} from '../../utils/appHelpers';

export interface CloudCoopSheetProps {
  isCloudSheetOpen: boolean;
  setIsCloudSheetOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSheetDragRatio?: (ratio: number) => void;
  cloudAccount: CloudAccountInfo | null;
  setCloudAccount: React.Dispatch<React.SetStateAction<CloudAccountInfo | null>>;
  cloudStatus: string;
  setCloudStatus: React.Dispatch<React.SetStateAction<string>>;
  syncCode: string;
  setSyncCode: React.Dispatch<React.SetStateAction<string>>;
  userProfile: UserProfile;
  setUserProfile: React.Dispatch<React.SetStateAction<UserProfile>>;
  coopRoomCode: string;
  setCoopRoomCode: React.Dispatch<React.SetStateAction<string>>;
  isInLiveRoom: boolean;
  livePeers: LiveGymPeerState[];
  liveRoomRef: React.MutableRefObject<{
    updateMyState: (s: LiveGymPeerState) => void;
    sendReaction: (emoji: string, label: string) => void;
    leave: () => void;
  } | null>;
  handleToggleLiveRoom: () => void;
  buildCurrentPayload: () => FullBackupPayload;
  applyBackupPayload: (rawIncoming: Partial<FullBackupPayload>, reason: string) => Promise<void>;
  workoutSessions?: WorkoutSessionRecord[];
  sbdTotal?: number;
  dayTonnage?: number;
  iosSettings: IOSSettings;
  showToast: (msg: string, ms?: number) => void;
}

type CoopSubTab = 'live' | 'challenges' | 'cloud';

const COOP_SUB_ORDER: Record<CoopSubTab, number> = {
  live: 0,
  challenges: 1,
  cloud: 2,
};

const WEEKLY_DUEL_GOALS = [15000, 20000, 30000] as const;

export const CloudCoopSheet: React.FC<CloudCoopSheetProps> = ({
  isCloudSheetOpen,
  setIsCloudSheetOpen,
  setSheetDragRatio,
  cloudAccount,
  setCloudAccount,
  cloudStatus,
  setCloudStatus,
  syncCode,
  setSyncCode,
  userProfile,
  setUserProfile,
  coopRoomCode,
  setCoopRoomCode,
  isInLiveRoom,
  livePeers,
  liveRoomRef,
  handleToggleLiveRoom,
  buildCurrentPayload,
  applyBackupPayload,
  workoutSessions = [],
  sbdTotal = 0,
  dayTonnage = 0,
  iosSettings,
  showToast,
}) => {
  const [subTab, setSubTab] = useState<CoopSubTab>('live');
  const [subDir, setSubDir] = useState<'none' | 'left' | 'right'>('none');
  const { roomMode, oneBarMode, pairHistory } = useCoopStore();
  const activePairStreak = pairHistory[(coopRoomCode.trim() || 'GYM77A').toUpperCase()] || null;
  const [weeklyDuelGoal, setWeeklyDuelGoal] = useState<number>(20000);

  const weeklyStats = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);
    const weekSessions = workoutSessions.filter((s) => {
      const d = new Date(s.date);
      return !Number.isNaN(d.getTime()) && d >= cutoff;
    });
    const tonnage = Math.round(
      weekSessions.reduce((sum, s) => sum + (s.tonnageKg || 0), 0) + dayTonnage
    );
    const sessionsCount = weekSessions.length + (dayTonnage > 0 ? 1 : 0);
    return { tonnage, sessionsCount };
  }, [workoutSessions, dayTonnage]);
  const [cloudLinkEmail, setCloudLinkEmail] = useState('');
  const [cloudLinkLoading, setCloudLinkLoading] = useState(false);

  const subTabs: { id: CoopSubTab; label: string }[] = [
    { id: 'live', label: isInLiveRoom ? `Зал (${livePeers.length + 1})` : 'Зал Live' },
    { id: 'challenges', label: 'Челленджи' },
    { id: 'cloud', label: 'Облако' },
  ];
  const activeSubIdx = Math.max(0, subTabs.findIndex((t) => t.id === subTab));
  const subTabAnimClass =
    subDir === 'right' ? 'ic-subtab-from-right' : subDir === 'left' ? 'ic-subtab-from-left' : '';
  const activeDuelGoalIdx = Math.max(
    0,
    WEEKLY_DUEL_GOALS.indexOf(weeklyDuelGoal as (typeof WEEKLY_DUEL_GOALS)[number])
  );

  // Monthly challenge stats from real workoutSessions
  const monthlyStats = useMemo(() => {
    const nowMonth = new Date().toISOString().slice(0, 7);
    const monthSessions = workoutSessions.filter((s) => s.date.startsWith(nowMonth));
    const tonnage = Math.round(
      monthSessions.reduce((sum, s) => sum + (s.tonnageKg || 0), 0) + dayTonnage
    );
    const sessionsCount = monthSessions.length + (dayTonnage > 0 ? 1 : 0);
    return { tonnage, sessionsCount };
  }, [workoutSessions, dayTonnage]);

  const leaderboard = useMemo(() => {
    const rows = [
      {
        id: 'me',
        name: userProfile.name || 'Вы',
        tonnage: Math.max(monthlyStats.tonnage, dayTonnage),
        status: isInLiveRoom ? 'В зале' : 'Локально',
        isMe: true,
      },
      ...livePeers.map((p, idx) => ({
        id: `peer-${idx}`,
        name: p.name,
        tonnage: Math.round((p.tonnageKg || 0) + (p.completedSets || 0) * 320),
        status: p.exercise || 'В зале',
        isMe: false,
      })),
    ];
    return rows.sort((a, b) => b.tonnage - a.tonnage);
  }, [userProfile.name, monthlyStats.tonnage, dayTonnage, isInLiveRoom, livePeers]);

  return (
    <BottomSheet
      isOpen={isCloudSheetOpen}
      onClose={() => setIsCloudSheetOpen(false)}
      onDragProgress={setSheetDragRatio}
      title="Co-op Зал и Облако"
      subtitle={isCloudConfigured() ? `${userProfile.name} · Realtime` : 'Локальный режим · Без ключей Supabase'}
      hapticsEnabled={iosSettings.hapticsEnabled}
    >
      <div className="space-y-4 mt-2 text-xs">
        {/* Clean Monochrome Segmented Control */}
        <div className="slate-well rounded-2xl p-1">
          <div className="relative grid grid-cols-3">
            <div
              style={{
                width: '33.3333%',
                transform: `translate3d(${activeSubIdx * 100}%, 0, 0)`,
              }}
              className="magnetic-pill absolute inset-y-0 left-0 px-0.5 pointer-events-none"
            >
              <div className="w-full h-full rounded-xl luma-primary-btn shadow-sm" />
            </div>
            {subTabs.map((t) => {
              const active = subTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    if (t.id === subTab) return;
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setSubDir(COOP_SUB_ORDER[t.id] > COOP_SUB_ORDER[subTab] ? 'right' : 'left');
                    setSubTab(t.id);
                  }}
                  className={`relative z-10 py-2 rounded-xl text-[11px] font-semibold transition-colors truncate px-1 ${
                    active ? 'text-[var(--ic-accent-fg)]' : 'luma-muted hover:opacity-100'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* ================= TAB 1: LIVE GYM ROOM ================= */}
        {subTab === 'live' && (
          <div key="live" className={`space-y-3.5 ${subTabAnimClass}`}>
            <div className="ic-grouped-section p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <UsersIcon className="w-4 h-4 luma-muted" />
                  <span className="font-semibold luma-title">Совместная тренировка</span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-semibold ${
                    isInLiveRoom ? 'bg-[var(--ic-accent)] text-[var(--ic-accent-fg)]' : 'luma-surface-tile luma-muted'
                  }`}
                >
                  {isInLiveRoom ? 'ONLINE' : 'OFFLINE'}
                </span>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={coopRoomCode}
                  onChange={(e) => setCoopRoomCode(e.target.value)}
                  placeholder="Код комнаты (напр. GYM77A)"
                  className="flex-1 slate-well rounded-xl px-3 py-2 font-mono text-xs uppercase luma-title placeholder:opacity-50 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                    handleToggleLiveRoom();
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold active:scale-95 transition-transform ${
                    isInLiveRoom ? 'luma-surface-tile text-[var(--ic-status-danger-ink)]' : 'luma-primary-btn'
                  }`}
                >
                  {isInLiveRoom ? 'Выйти' : 'Войти'}
                </button>
              </div>

              {/* 3-Second Lobby Actions: Generate 6-char code + Copy Invite Link */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
                    let code = '';
                    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
                    setCoopRoomCode(code);
                    showToast(`Код лобби: ${code}`);
                  }}
                  className="py-2 px-3 rounded-xl luma-surface-tile text-[11px] font-semibold luma-title active:scale-95 transition-transform"
                >
                  Новый код
                </button>
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    const cleanCode = (coopRoomCode.trim() || 'GYM77A').toUpperCase();
                    const url = `${window.location.origin}${window.location.pathname}?coop=${encodeURIComponent(cleanCode)}`;
                    navigator.clipboard?.writeText(url).catch(() => {});
                    showToast('Ссылка-приглашение скопирована');
                  }}
                  className="py-2 px-3 rounded-xl luma-surface-tile text-[11px] font-semibold luma-title active:scale-95 transition-transform"
                >
                  Скопировать ссылку
                </button>
              </div>

              {/* Room Mode & One-Bar Mode */}
              <div className="space-y-2 pt-1 border-t border-[var(--ic-divider)]">
                <div className="relative grid grid-cols-2 p-1 rounded-xl slate-well">
                  <div
                    aria-hidden="true"
                    style={{
                      width: 'calc((100% - 8px) / 2)',
                      transform: `translate3d(${roomMode === 'free' ? 100 : 0}%, 0, 0)`,
                    }}
                    className="ic-segmented-thumb pointer-events-none absolute top-1 bottom-1 left-1 rounded-lg ic-mono-pill-active"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                      coopStore.setRoomMode('sync');
                    }}
                    className={`ic-press-sm relative z-10 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                      roomMode === 'sync' ? 'luma-title' : 'luma-muted'
                    }`}
                  >
                    Синхронный
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                      coopStore.setRoomMode('free');
                    }}
                    className={`ic-press-sm relative z-10 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                      roomMode === 'free' ? 'luma-title' : 'luma-muted'
                    }`}
                  >
                    Свободный зал
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    coopStore.setOneBarMode(!oneBarMode);
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl slate-well text-left"
                >
                  <div>
                    <div className="text-[11px] font-semibold luma-title">Режим «Одна штанга»</div>
                    <div className="text-[10px] luma-muted">Передача очереди после каждого подхода</div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold ${
                      oneBarMode
                        ? 'bg-[var(--ic-status-done-bg)] border border-[var(--ic-status-done-border)] text-[var(--ic-status-done-ink)]'
                        : 'luma-surface-tile luma-muted'
                    }`}
                  >
                    {oneBarMode ? 'ВКЛ' : 'ВЫКЛ'}
                  </span>
                </button>

                {activePairStreak && (
                  <div className="px-3 py-2 rounded-xl bg-[var(--ic-status-done-bg)] border border-[var(--ic-status-done-border)] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-[var(--ic-status-done-ink)] truncate">
                        Вместе в зале: {activePairStreak.sessionsCount} трен.
                      </div>
                      <div className="font-mono text-[10px] luma-muted">
                        С {activePairStreak.partnerName} · {(activePairStreak.totalTonnageKg / 1000).toFixed(1)} т общего тоннажа
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Quick Peer Reactions */}
              {isInLiveRoom && (
                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  {[
                    { id: 'power', label: 'Мощно', Icon: FlameIcon },
                    { id: 'lightweight', label: 'Лёгкий вес', Icon: BoltIcon },
                    { id: 'record', label: 'Рекорд', Icon: TrophyIcon },
                  ].map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                        liveRoomRef.current?.sendReaction('', label);
                        showToast(`Отправлено: ${label}`, 1800);
                      }}
                      className="ic-mono-btn flex flex-col items-center justify-center gap-1 py-2 px-1.5 rounded-xl text-[11px] font-semibold luma-title active:scale-95 transition-transform"
                    >
                      <Icon className="w-4 h-4 ic-signal-text shrink-0" />
                      <span className="truncate max-w-full">{label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Live Peers & Activity Feed */}
            <div className="space-y-2">
              <div className="ic-grouped-label !px-1">
                Участники комнаты ({livePeers.length + (isInLiveRoom ? 1 : 0)})
              </div>
              {livePeers.length === 0 ? (
                <div className="ic-grouped-section p-5 text-center space-y-1">
                  <div className="text-xs font-medium luma-title">
                    {isInLiveRoom ? 'Ждём друзей в комнате' : 'Комната не активна'}
                  </div>
                  <p className="text-[11px] luma-muted">
                    Отправь другу код <span className="font-mono luma-title">{coopRoomCode || 'gym-01'}</span>, чтобы видеть подходы друг друга в реальном времени.
                  </p>
                </div>
              ) : (
                <div className="ic-grouped-section">
                  {livePeers.map((peer, idx) => {
                    const av = getPeerAvatarStyle(peer.name);
                    return (
                      <div
                        key={`${peer.name}-${idx}`}
                        className="ic-grouped-row flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            style={{ backgroundColor: av.bg, color: av.text }}
                            className="w-8 h-8 rounded-full flex items-center justify-center font-mono text-xs font-bold shrink-0"
                          >
                            {av.initial}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold luma-title truncate">{peer.name}</div>
                            <div className="text-[10px] luma-muted truncate">
                              {peer.exercise || 'Отдыхает'} · {peer.completedSets}/{peer.totalSets} подх.
                            </div>
                          </div>
                        </div>
                        <div className="font-mono tabular text-xs font-semibold ic-signal-text shrink-0">
                          {Math.round(peer.tonnageKg || 0)} кг
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= TAB 2: MONTHLY CHALLENGES & LEADERBOARD ================= */}
        {subTab === 'challenges' && (
          <div key="challenges" className={`space-y-3.5 ${subTabAnimClass}`}>
            {/* Monthly Goals */}
            <div className="ic-grouped-section p-3.5 space-y-3">
              {/* Weekly Duel Card */}
              <div className="pb-3 mb-2 border-b border-[var(--ic-card-border)] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold luma-title">Недельная дуэль</div>
                    <div className="text-[10px] luma-muted">
                      Твой темп за 7 дней · {weeklyStats.sessionsCount} трен.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const codeText = `IRON CORE Дуэль недели (${weeklyDuelGoal} кг) · Комната: ${coopRoomCode || 'iron-duel'} · Мой результат: ${weeklyStats.tonnage} кг`;
                      void navigator.clipboard?.writeText(codeText).catch(() => {});
                      NativeiOSBridge.haptic('success', iosSettings.hapticsEnabled);
                      showToast('Приглашение в дуэль скопировано', 2200);
                    }}
                    className="px-2.5 py-1 rounded-full luma-primary-btn text-[10px] font-semibold active:scale-95"
                  >
                    Вызвать друга
                  </button>
                </div>

                <div className="relative grid grid-cols-3 p-0.5 rounded-xl slate-well">
                  <div
                    aria-hidden="true"
                    style={{
                      width: 'calc((100% - 4px) / 3)',
                      transform: `translate3d(${activeDuelGoalIdx * 100}%, 0, 0)`,
                    }}
                    className="ic-segmented-thumb pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 rounded-lg bg-[var(--ic-accent)]"
                  />
                  {WEEKLY_DUEL_GOALS.map((g) => {
                    const active = weeklyDuelGoal === g;
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => {
                          NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                          setWeeklyDuelGoal(g);
                        }}
                        className={`ic-press-sm relative z-10 py-1 rounded-lg font-mono text-[10px] font-semibold transition-colors ${
                          active ? 'text-[var(--ic-accent-fg)]' : 'luma-muted hover:opacity-100'
                        }`}
                      >
                        {(g / 1000).toFixed(0)}т
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1">
                  <div className="flex items-baseline justify-between text-[11px]">
                    <span className="luma-muted">Недельный тоннаж</span>
                    <span className="font-mono tabular luma-title font-semibold">
                      <AnimatedNumber value={weeklyStats.tonnage} /> / {weeklyDuelGoal} кг
                    </span>
                  </div>
                  <div className="ic-bar-track w-full">
                    {(() => {
                      const p = Math.min(1, Math.max(0, weeklyStats.tonnage / weeklyDuelGoal));
                      return (
                        <div
                          style={
                            {
                              '--ic-p': `${p}`,
                              '--ic-bar-color': 'var(--ic-accent)',
                            } as React.CSSProperties
                          }
                          className={`ic-bar-fill ${p <= 0 ? '' : p >= 1 ? 'is-full' : 'is-drift'}`}
                        />
                      );
                    })()}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold luma-title">Челленджи месяца</span>
                <span className="font-mono tabular text-[10px] luma-muted">
                  SBD {sbdTotal} кг
                </span>
              </div>

              {[
                {
                  label: 'Тоннаж месяца',
                  cur: monthlyStats.tonnage,
                  target: 50000,
                  unit: 'кг',
                },
                {
                  label: 'Тренировки',
                  cur: monthlyStats.sessionsCount,
                  target: 16,
                  unit: 'сес.',
                },
              ].map((ch) => {
                const pct = Math.min(100, Math.round((ch.cur / ch.target) * 100));
                return (
                  <div key={ch.label} className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-[11px]">
                      <span className="luma-muted">{ch.label}</span>
                      <span className="font-mono tabular luma-title font-semibold">
                        <AnimatedNumber value={ch.cur} /> / {ch.target} {ch.unit}
                      </span>
                    </div>
                    <div className="ic-bar-track w-full">
                      {(() => {
                        const p = Math.min(1, Math.max(0, pct / 100));
                        return (
                          <div
                            style={
                              {
                                '--ic-p': `${p}`,
                                '--ic-bar-color': 'var(--ic-accent)',
                              } as React.CSSProperties
                            }
                            className={`ic-bar-fill ${p <= 0 ? '' : p >= 1 ? 'is-full' : 'is-drift'}`}
                          />
                        );
                      })()}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Room Leaderboard */}
            <div className="space-y-2">
              <div className="ic-grouped-label !px-1">Зачёт по тоннажу</div>
              <div className="ic-grouped-section">
                {leaderboard.map((row, idx) => (
                  <div
                    key={row.id}
                    className="ic-grouped-row flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-5 text-center font-mono tabular text-xs font-bold luma-muted">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold luma-title truncate">
                          {row.name} {row.isMe ? '(Вы)' : ''}
                        </div>
                        <div className="text-[10px] luma-muted truncate">{row.status}</div>
                      </div>
                    </div>
                    <span className="font-mono tabular text-xs font-semibold ic-signal-text shrink-0">
                      {row.tonnage} кг
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 3: SUPABASE CLOUD BACKUP ================= */}
        {subTab === 'cloud' && (
          <div key="cloud" className={`space-y-3.5 ${subTabAnimClass}`}>
            <div className="ic-grouped-section p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold luma-title">Аккаунт между устройствами</span>
                <span className="text-[10px] font-mono luma-muted">
                  {cloudAccount?.email
                    ? cloudAccount.email
                    : cloudAccount?.userId
                      ? `Гость · ${cloudAccount.userId.slice(0, 6)}`
                      : 'Локально'}
                </span>
              </div>
              {cloudAccount?.email ? (
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[11px] ic-signal-text">Привязан к почте</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await signOutCloudAccount();
                      setCloudAccount(null);
                      setCloudStatus('Вышли из аккаунта.');
                    }}
                    className="px-2.5 py-1 rounded-lg luma-surface-tile text-[11px] font-semibold active:scale-95"
                  >
                    Выйти
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="email"
                    value={cloudLinkEmail}
                    onChange={(e) => setCloudLinkEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="flex-1 slate-well rounded-xl px-3 py-2 text-xs luma-title focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={cloudLinkLoading}
                    onClick={async () => {
                      setCloudLinkLoading(true);
                      const res = await sendCloudEmailLink(cloudLinkEmail);
                      setCloudLinkLoading(false);
                      setCloudStatus(res.message);
                      if (res.ok) setCloudLinkEmail('');
                    }}
                    className="luma-primary-btn px-3.5 py-2 rounded-xl font-semibold text-[11px] active:scale-95 disabled:opacity-50"
                  >
                    {cloudLinkLoading ? '…' : 'Привязать'}
                  </button>
                </div>
              )}
            </div>

            <div className="ic-grouped-section p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] luma-muted">Личный код облака</label>
                <button
                  type="button"
                  onClick={() => {
                    const nextCode = generateUniqueSyncCode();
                    setSyncCode(nextCode);
                    setUserProfile((p) => ({ ...p, syncCode: nextCode }));
                    setCloudStatus(`Новый код: ${nextCode}`);
                  }}
                  className="text-[11px] luma-muted hover:opacity-100 underline"
                >
                  Сгенерировать
                </button>
              </div>
              <input
                type="text"
                value={syncCode}
                onChange={(e) => {
                  setSyncCode(e.target.value);
                  setUserProfile((p) => ({ ...p, syncCode: e.target.value }));
                }}
                placeholder="iron-xxxxxx"
                className="w-full slate-well rounded-xl px-3 py-2 font-mono text-xs luma-title focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    setCloudStatus('Отправка...');
                    const res = await pushBackupToCloud(syncCode, buildCurrentPayload());
                    setCloudStatus(res.ok ? 'Сохранено в облако' : res.error || 'Ошибка');
                  }}
                  className="luma-primary-btn py-2.5 rounded-xl font-semibold active:scale-95 inline-flex items-center justify-center gap-1.5"
                >
                  <UploadIcon className="w-3.5 h-3.5" />
                  <span>Выгрузить</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setCloudStatus('Загрузка...');
                    const res = await pullBackupFromCloud(syncCode);
                    if (res.ok && res.payload) {
                      await applyBackupPayload(res.payload, 'Загрузка из облака');
                      setCloudStatus('Данные загружены');
                    } else {
                      setCloudStatus(res.error || 'Ошибка');
                    }
                  }}
                  className="luma-surface-tile py-2.5 rounded-xl font-medium active:scale-95 inline-flex items-center justify-center gap-1.5"
                >
                  <DownloadIcon className="w-3.5 h-3.5" />
                  <span>Загрузить</span>
                </button>
              </div>
              {cloudStatus && (
                <div className="text-[11px] font-mono luma-muted text-center pt-1">
                  {cloudStatus}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
