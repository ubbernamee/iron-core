import React, { useEffect, useMemo, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';
import { calculatePlateDelta } from '../engine/math';
import type { LiveGymPeerState } from '../services/cloudSync';
import { coopStore, useCoopStore, type CoopNudgeIconId, type CoopViewMode } from '../stores/coopStore';
import { getPeerAvatarStyle } from '../utils/appHelpers';
import { BoltIcon, FlameIcon, TrophyIcon, UsersIcon } from './Icons';

function formatCountdown(endsAt: number | null | undefined, nowMs: number): string | null {
  if (!endsAt || endsAt <= nowMs) return null;
  const sec = Math.max(0, Math.ceil((endsAt - nowMs) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export interface CoopLiveHudBarProps {
  myName: string;
  myWeightKg?: number | null;
  hapticsEnabled: boolean;
  onOpenLobby: () => void;
  onPassTurn: (toName: string) => void;
  onCelebratePr?: (partnerName: string) => void;
}

export const CoopLiveHudBar: React.FC<CoopLiveHudBarProps> = React.memo(({
  myName,
  myWeightKg = null,
  hapticsEnabled,
  onOpenLobby,
  onPassTurn,
  onCelebratePr,
}) => {
  const { peers, activePeerIdx, viewMode, isConnected, oneBarMode, turnOwner } = useCoopStore();
  const [nowMs, setNowMs] = useState(() => Date.now());

  const partner = peers[activePeerIdx] || peers[0] || null;
  const hasRestTimer = Boolean(partner?.restEndsAt && partner.restEndsAt > nowMs);

  useEffect(() => {
    if (!hasRestTimer) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasRestTimer]);

  const plateDelta = useMemo(() => {
    if (!partner || (!oneBarMode && !partner.oneBarMode)) return null;
    if (!myWeightKg || !partner.weightKg || myWeightKg < 20 || partner.weightKg < 20) return null;
    return calculatePlateDelta(partner.weightKg, myWeightKg, 20);
  }, [partner, oneBarMode, myWeightKg]);

  if (!isConnected) return null;

  const restLabel = formatCountdown(partner?.restEndsAt, nowMs);
  const isOneBarActive = Boolean(oneBarMode || partner?.oneBarMode);
  const isMyTurn = Boolean(
    isOneBarActive && turnOwner && turnOwner.toLowerCase() === myName.trim().toLowerCase()
  );

  const switchMode = (next: CoopViewMode) => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    coopStore.setViewMode(next);
  };

  return (
    <div className="max-w-5xl mx-auto mb-3 animate-cascade">
      <div className="rounded-2xl bg-[var(--ic-card-bg)] border border-emerald-400/25 px-3 py-2.5 backdrop-blur-md space-y-2">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              if (partner) {
                coopStore.setViewMode(viewMode === 'partner' ? 'me' : 'partner');
              } else {
                onOpenLobby();
              }
            }}
            className="flex items-center gap-2.5 min-w-0 text-left flex-1 active:opacity-80 transition-opacity"
          >
            {partner ? (
              (() => {
                const av = getPeerAvatarStyle(partner.name);
                return (
                  <span
                    className={`w-7 h-7 rounded-lg ${av.bg} ${av.text} font-mono text-xs font-extrabold flex items-center justify-center shrink-0`}
                  >
                    {av.initial}
                  </span>
                );
              })()
            ) : (
              <span className="w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-300 flex items-center justify-center shrink-0">
                <UsersIcon className="w-3.5 h-3.5" />
              </span>
            )}

            <div className="min-w-0 flex-1">
              {partner ? (
                <>
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                    <span className="text-[11px] font-bold luma-title truncate">
                      {partner.name} · {partner.exercise}
                    </span>
                  </div>
                  <div className="font-mono text-[10px] luma-muted truncate">
                    {restLabel
                      ? `Отдых ${restLabel}`
                      : partner.status === 'done'
                      ? 'Тренировка завершена'
                      : partner.weightKg
                      ? `${partner.weightKg} кг × ${partner.reps}`
                      : 'Без доп. веса'}{' '}
                    · {partner.completedSets}/{partner.totalSets} подх.
                  </div>
                </>
              ) : (
                <>
                  <div className="text-[11px] font-semibold luma-title">Лобби активно · ждём напарника</div>
                  <div className="font-mono text-[10px] luma-muted">Нажми, чтобы скопировать код комнаты</div>
                </>
              )}
            </div>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            {isOneBarActive && partner && (
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('heavy', hapticsEnabled);
                  onPassTurn(isMyTurn ? partner.name : myName.trim() || 'Атлет');
                }}
                className={`px-2 py-1 rounded-lg font-mono text-[9px] font-bold active:scale-95 transition-transform ${
                  isMyTurn
                    ? 'bg-emerald-400/20 border border-emerald-400/40 text-emerald-300'
                    : 'luma-surface-tile luma-muted'
                }`}
              >
                {isMyTurn ? 'ТВОЯ ОЧЕРЕДЬ · ПЕРЕДАТЬ' : turnOwner ? `ОЧЕРЕДЬ: ${turnOwner}` : 'ПЕРЕДАТЬ ШТАНГУ'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', hapticsEnabled);
                onOpenLobby();
              }}
              className="px-2 py-1 rounded-lg luma-surface-tile font-mono text-[10px] font-semibold text-emerald-300 active:scale-95 transition-transform"
            >
              LIVE
            </button>
          </div>
        </div>

        {/* Live PR Congratulation Banner */}
        {partner?.prBanner && (
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-amber-400/10 border border-amber-400/30">
            <span className="text-[11px] font-semibold text-amber-200 truncate">
              {partner.name}: {partner.prBanner}
            </span>
            {onCelebratePr && (
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('heavy', hapticsEnabled);
                  onCelebratePr(partner.name);
                }}
                className="px-2.5 py-1 rounded-lg bg-amber-400/20 text-amber-100 text-[10px] font-bold shrink-0 active:scale-95 transition-transform"
              >
                Поздравить
              </button>
            )}
          </div>
        )}

        {/* Smart Plate Delta Strip (One-Bar Mode) */}
        {plateDelta && (
          <div className="px-2.5 py-1.5 rounded-xl slate-well border border-white/[0.06] flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold text-emerald-300 shrink-0">Блины:</span>
            <span className="font-mono text-[10px] luma-title truncate">{plateDelta.summary}</span>
          </div>
        )}

        {partner && (
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full slate-well border border-white/[0.06]">
              <button
                type="button"
                onClick={() => switchMode('me')}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                  viewMode === 'me' ? 'ic-mono-pill-active luma-title' : 'luma-muted'
                }`}
              >
                Я
              </button>
              <button
                type="button"
                onClick={() => switchMode('partner')}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                  viewMode === 'partner' ? 'ic-mono-pill-active luma-title' : 'luma-muted'
                }`}
              >
                {partner.name}
              </button>
              <button
                type="button"
                onClick={() => switchMode('split')}
                className={`hidden lg:inline-flex px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                  viewMode === 'split' ? 'ic-mono-pill-active luma-title' : 'luma-muted'
                }`}
              >
                Сплит 50/50
              </button>
            </div>

            {peers.length > 1 && (
              <div className="flex items-center gap-1 overflow-x-auto">
                {peers.map((p, idx) => (
                  <button
                    key={`${p.name}-${idx}`}
                    type="button"
                    onClick={() => {
                      NativeiOSBridge.haptic('light', hapticsEnabled);
                      coopStore.setActivePeerIdx(idx);
                    }}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-medium transition-colors ${
                      idx === activePeerIdx ? 'bg-emerald-400/20 text-emerald-200' : 'luma-muted'
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

export { CoopPartnerWorkoutScreen, type CoopPartnerWorkoutScreenProps } from './CoopPartnerWorkoutScreen';

export interface CoopNudgeOverlayProps {
  position: 'island' | 'dock' | 'center';
  hapticsEnabled: boolean;
}

const renderNudgeIcon = (icon: CoopNudgeIconId | undefined, className: string) => {
  if (icon === 'flame') return <FlameIcon className={className} />;
  if (icon === 'bolt') return <BoltIcon className={className} />;
  if (icon === 'trophy') return <TrophyIcon className={className} />;
  return null;
};

export const CoopNudgeOverlay: React.FC<CoopNudgeOverlayProps> = React.memo(({
  position,
  hapticsEnabled,
}) => {
  const { lastNudge } = useCoopStore();
  if (!lastNudge || position === 'island') return null;

  if (position === 'center') {
    const iconNode = renderNudgeIcon(lastNudge.icon, 'w-6 h-6 ic-signal-text shrink-0');
    return (
      <div className="fixed inset-0 z-[75] pointer-events-none flex items-center justify-center px-6">
        <div
          key={`center-nudge-${lastNudge.at}`}
          className="animate-cascade max-w-sm w-full rounded-3xl bg-[var(--ic-sheet-bg)] border border-[var(--ic-status-done-border)] px-6 py-5 text-center shadow-[var(--ic-nav-shadow)]"
        >
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--ic-status-done-bg)] border border-[var(--ic-status-done-border)] font-mono text-[10px] font-bold text-[var(--ic-status-done-ink)] mb-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--ic-status-done-ink)] ic-live-dot" />
            {lastNudge.from}
          </div>
          <div className="flex items-center justify-center gap-2 text-2xl sm:text-3xl font-extrabold tracking-tight luma-title leading-tight break-words">
            {iconNode}
            <span>{lastNudge.label}</span>
          </div>
        </div>
      </div>
    );
  }

  // Default: 'dock' — floating capsule right above FloatingTabDock
  const dockIconNode = renderNudgeIcon(lastNudge.icon, 'w-4 h-4 ic-signal-text shrink-0');
  return (
    <div className="fixed bottom-[calc(5.75rem+var(--sab))] left-1/2 -translate-x-1/2 z-[72] w-[calc(100%-2rem)] max-w-sm pointer-events-auto">
      <button
        type="button"
        key={`dock-nudge-${lastNudge.at}`}
        onClick={() => {
          NativeiOSBridge.haptic('light', hapticsEnabled);
          coopStore.setLastNudge(null);
        }}
        className="ic-tactile w-full animate-cascade rounded-2xl bg-[var(--ic-sheet-bg)] border border-[var(--ic-status-done-border)] px-4 py-3 shadow-[var(--ic-nav-shadow)] flex items-center justify-between gap-3 text-left"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {dockIconNode || (
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--ic-status-done-ink)] ic-live-dot shrink-0" />
          )}
          <div className="min-w-0">
            <div className="font-mono text-[10px] font-semibold text-[var(--ic-status-done-ink)] truncate">
              {lastNudge.from}
            </div>
            <div className="text-sm font-bold luma-title truncate">
              {lastNudge.label}
            </div>
          </div>
        </div>
        <span className="px-2 py-0.5 rounded-lg luma-surface-tile font-mono text-[10px] font-semibold luma-muted shrink-0">
          OK
        </span>
      </button>
    </div>
  );
});
