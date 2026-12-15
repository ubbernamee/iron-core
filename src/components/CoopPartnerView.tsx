import React, { useEffect, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';
import type { LiveGymPeerState } from '../services/cloudSync';
import { coopStore, useCoopStore, type CoopViewMode } from '../stores/coopStore';
import { getPeerAvatarStyle } from '../utils/appHelpers';
import { CheckIcon, UsersIcon } from './Icons';

function formatCountdown(endsAt: number | null | undefined, nowMs: number): string | null {
  if (!endsAt || endsAt <= nowMs) return null;
  const sec = Math.max(0, Math.ceil((endsAt - nowMs) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export interface CoopLiveHudBarProps {
  myName: string;
  hapticsEnabled: boolean;
  onOpenLobby: () => void;
}

export const CoopLiveHudBar: React.FC<CoopLiveHudBarProps> = React.memo(({
  myName,
  hapticsEnabled,
  onOpenLobby,
}) => {
  const { peers, activePeerIdx, viewMode, isConnected } = useCoopStore();
  const [nowMs, setNowMs] = useState(() => Date.now());

  const partner = peers[activePeerIdx] || peers[0] || null;
  const hasRestTimer = Boolean(partner?.restEndsAt && partner.restEndsAt > nowMs);

  useEffect(() => {
    if (!hasRestTimer) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasRestTimer]);

  if (!isConnected) return null;

  const restLabel = formatCountdown(partner?.restEndsAt, nowMs);
  const isMyTurn = Boolean(
    partner?.oneBarMode && partner?.turnOwner && partner.turnOwner.toLowerCase() === myName.trim().toLowerCase()
  );

  const switchMode = (next: CoopViewMode) => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    coopStore.setViewMode(next);
  };

  return (
    <div className="max-w-5xl mx-auto mb-3 animate-cascade">
      <div className="rounded-2xl bg-[var(--ic-surface)]/90 border border-emerald-400/25 px-3 py-2.5 backdrop-blur-md space-y-2">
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
            {isMyTurn && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-400/40 font-mono text-[9px] font-bold text-emerald-300">
                ТВОЯ ОЧЕРЕДЬ
              </span>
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

        {partner && (
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full slate-well border border-white/[0.06]">
              <button
                type="button"
                onClick={() => switchMode('me')}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-all ${
                  viewMode === 'me' ? 'ic-mono-pill-active luma-title' : 'luma-muted'
                }`}
              >
                Я
              </button>
              <button
                type="button"
                onClick={() => switchMode('partner')}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-all ${
                  viewMode === 'partner' ? 'ic-mono-pill-active luma-title' : 'luma-muted'
                }`}
              >
                {partner.name}
              </button>
              <button
                type="button"
                onClick={() => switchMode('split')}
                className={`hidden lg:inline-flex px-3 py-1 rounded-full text-[11px] font-semibold transition-all ${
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

export interface CoopPartnerWorkoutScreenProps {
  partner: LiveGymPeerState;
  myName: string;
  hapticsEnabled: boolean;
  onSendNudge: (label: string) => void;
  onPassTurn: (partnerName: string) => void;
  onBackToMine?: () => void;
}

const TACTICAL_NUDGES = ['Давай!', 'Страхую', 'Жду', 'Мощь'] as const;

export const CoopPartnerWorkoutScreen: React.FC<CoopPartnerWorkoutScreenProps> = React.memo(({
  partner,
  myName,
  hapticsEnabled,
  onSendNudge,
  onPassTurn,
  onBackToMine,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!partner.restEndsAt || partner.restEndsAt <= Date.now()) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [partner.restEndsAt]);

  const restLabel = formatCountdown(partner.restEndsAt, nowMs);
  const pct = partner.totalSets > 0 ? Math.min(100, Math.round((partner.completedSets / partner.totalSets) * 100)) : 0;
  const av = getPeerAvatarStyle(partner.name);
  const blocks = partner.workoutBlocks || [];
  const isMyTurn = Boolean(
    partner.oneBarMode && partner.turnOwner && partner.turnOwner.toLowerCase() === myName.trim().toLowerCase()
  );

  return (
    <div className="space-y-3 pb-24">
      {/* Partner Header Card */}
      <div className="slate-card rounded-[22px] p-4 space-y-3 border border-emerald-400/20">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-10 h-10 rounded-2xl ${av.bg} ${av.text} font-mono text-sm font-extrabold flex items-center justify-center shrink-0`}
            >
              {av.initial}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold luma-title truncate">{partner.name}</span>
                <span className="px-1.5 py-0.5 rounded-md bg-emerald-400/15 font-mono text-[9px] font-bold text-emerald-300">
                  {partner.roomMode === 'free' ? 'СВОБОДНЫЙ' : 'СИНХРОН'}
                </span>
              </div>
              <div className="text-[11px] luma-muted truncate">
                {partner.programName || 'Тренировка'}
                {partner.dayTitle ? ` · ${partner.dayTitle}` : ''}
              </div>
            </div>
          </div>

          {onBackToMine && (
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', hapticsEnabled);
                onBackToMine();
              }}
              className="px-2.5 py-1.5 rounded-xl luma-surface-tile text-[11px] font-semibold luma-title active:scale-95 transition-transform"
            >
              К моей
            </button>
          )}
        </div>

        {/* Live Status Strip */}
        <div className="grid grid-cols-3 gap-2">
          <div className="slate-well rounded-xl p-2.5">
            <div className="text-[10px] luma-muted">Статус</div>
            <div className="font-mono text-xs font-bold luma-title mt-0.5">
              {restLabel ? `Отдых ${restLabel}` : partner.status === 'done' ? 'Готово' : 'В работе'}
            </div>
          </div>
          <div className="slate-well rounded-xl p-2.5">
            <div className="text-[10px] luma-muted">Подходы</div>
            <div className="font-mono text-xs font-bold luma-title mt-0.5">
              {partner.completedSets}/{partner.totalSets} ({pct}%)
            </div>
          </div>
          <div className="slate-well rounded-xl p-2.5">
            <div className="text-[10px] luma-muted">Тоннаж</div>
            <div className="font-mono text-xs font-bold luma-title mt-0.5">
              {Math.round(partner.tonnageKg || 0).toLocaleString('ru-RU')} кг
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
          <div
            className="h-full rounded-full bg-emerald-400 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* PR / Heavy Set Banner */}
        {partner.prBanner && (
          <div className="px-3 py-2 rounded-xl bg-amber-400/10 border border-amber-400/30 text-[11px] font-semibold text-amber-200">
            {partner.prBanner}
          </div>
        )}

        {/* Tactical Haptic Nudges + One-Bar Turn Pass */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {TACTICAL_NUDGES.map((label) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('medium', hapticsEnabled);
                onSendNudge(label);
              }}
              className="px-3 py-1.5 rounded-xl luma-surface-tile text-[11px] font-semibold luma-title hover:bg-white/[0.08] active:scale-95 transition-all"
            >
              {label}
            </button>
          ))}
          {partner.oneBarMode && (
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('heavy', hapticsEnabled);
                onPassTurn(partner.name);
              }}
              className={`ml-auto px-3 py-1.5 rounded-xl text-[11px] font-semibold active:scale-95 transition-all ${
                isMyTurn
                  ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200'
                  : 'luma-primary-btn'
              }`}
            >
              {isMyTurn ? 'Снаряд свободен · Передать' : 'Передать штангу'}
            </button>
          )}
        </div>
      </div>

      {/* Partner Live Exercise List (Read-Only Mirror) */}
      {blocks.length > 0 ? (
        <div className="space-y-2.5">
          {blocks.map((ex, idx) => {
            const doneCount = ex.sets.filter((s) => s.done).length;
            const isCurrent = ex.name === partner.exercise;
            return (
              <div
                key={`${ex.name}-${idx}`}
                className={`slate-card rounded-[20px] p-3.5 space-y-2.5 border ${
                  isCurrent ? 'border-emerald-400/35' : 'border-white/[0.05]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold luma-title truncate">{ex.name}</div>
                  </div>
                  <span className="font-mono text-[10px] luma-muted shrink-0">
                    {doneCount}/{ex.sets.length}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {ex.sets.map((st, sIdx) => (
                    <div
                      key={sIdx}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-mono ${
                        st.done
                          ? 'bg-emerald-500/12 border border-emerald-400/25 text-emerald-200'
                          : 'slate-well luma-muted'
                      }`}
                    >
                      <span className="text-[11px] opacity-75">#{sIdx + 1}</span>
                      <span className="font-semibold">
                        {st.weightKg !== null ? `${st.weightKg} кг` : 'Свой вес'} × {st.reps}
                        {st.rpe ? ` · RPE ${st.rpe}` : ''}
                      </span>
                      <span className="w-4 h-4 flex items-center justify-center">
                        {st.done ? <CheckIcon className="w-3.5 h-3.5 text-emerald-400" /> : '—'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="slate-card rounded-[20px] p-5 text-center space-y-1">
          <div className="text-xs font-semibold luma-title">Текущее упражнение: {partner.exercise}</div>
          <div className="font-mono text-[11px] luma-muted">
            {partner.weightKg ? `${partner.weightKg} кг × ${partner.reps}` : 'Ожидание полного списка подходов...'}
          </div>
        </div>
      )}
    </div>
  );
});
