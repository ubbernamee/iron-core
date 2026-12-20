import React, { useEffect, useMemo, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';
import { calculatePlateDelta } from '../engine/math';
import type { LiveGymPeerState } from '../services/cloudSync';
import { coopStore, useCoopStore, type CoopNudgeIconId, type CoopViewMode } from '../stores/coopStore';
import { getPeerAvatarStyle } from '../utils/appHelpers';
import { BoltIcon, CheckIcon, FlameIcon, TrophyIcon, UsersIcon } from './Icons';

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
  myWeightKg?: number | null;
  myDots?: number;
  hapticsEnabled: boolean;
  onSendNudge: (label: string) => void;
  onPassTurn: (toName: string) => void;
  onBackToMine?: () => void;
}

const DEFAULT_TACTICAL_NUDGES = ['Давай!', 'Страхую', 'Жду', 'Мощь'] as const;
const NUDGES_STORAGE_KEY = 'ironcore_coop_nudges_v1';

function loadCustomNudges(): string[] {
  if (typeof window === 'undefined') return [...DEFAULT_TACTICAL_NUDGES];
  try {
    const raw = localStorage.getItem(NUDGES_STORAGE_KEY);
    if (!raw) return [...DEFAULT_TACTICAL_NUDGES];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length === 4) {
      return parsed.map((v, i) => {
        const s = typeof v === 'string' ? v.trim().slice(0, 24) : '';
        return s || DEFAULT_TACTICAL_NUDGES[i];
      });
    }
  } catch {}
  return [...DEFAULT_TACTICAL_NUDGES];
}

export const CoopPartnerWorkoutScreen: React.FC<CoopPartnerWorkoutScreenProps> = React.memo(({
  partner,
  myName,
  myWeightKg = null,
  myDots = 0,
  hapticsEnabled,
  onSendNudge,
  onPassTurn,
  onBackToMine,
}) => {
  const { oneBarMode, turnOwner } = useCoopStore();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [customNudges, setCustomNudges] = useState<string[]>(() => loadCustomNudges());
  const [isEditingNudges, setIsEditingNudges] = useState(false);
  const [draftNudges, setDraftNudges] = useState<string[]>(() => loadCustomNudges());

  const saveCustomNudges = () => {
    const cleaned = draftNudges.map((v, i) => v.trim().slice(0, 24) || DEFAULT_TACTICAL_NUDGES[i]);
    setCustomNudges(cleaned);
    setDraftNudges(cleaned);
    try {
      localStorage.setItem(NUDGES_STORAGE_KEY, JSON.stringify(cleaned));
    } catch {}
    setIsEditingNudges(false);
  };

  useEffect(() => {
    if (!partner.restEndsAt || partner.restEndsAt <= Date.now()) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [partner.restEndsAt]);

  const restLabel = formatCountdown(partner.restEndsAt, nowMs);
  const pct = partner.totalSets > 0 ? Math.min(100, Math.round((partner.completedSets / partner.totalSets) * 100)) : 0;
  const av = getPeerAvatarStyle(partner.name);
  const blocks = partner.workoutBlocks || [];
  const isOneBarActive = Boolean(oneBarMode || partner.oneBarMode);
  const isMyTurn = Boolean(
    isOneBarActive && turnOwner && turnOwner.toLowerCase() === myName.trim().toLowerCase()
  );

  const plateDelta = useMemo(() => {
    if (!isOneBarActive || !myWeightKg || !partner.weightKg || myWeightKg < 20 || partner.weightKg < 20) return null;
    return calculatePlateDelta(myWeightKg, partner.weightKg, 20);
  }, [isOneBarActive, myWeightKg, partner.weightKg]);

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

        {/* Live Status + Fair DOTS / Intensity Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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
          <div className="slate-well rounded-xl p-2.5">
            <div className="text-[10px] luma-muted">DOTS · % 1ПМ</div>
            <div className="font-mono text-xs font-bold luma-title mt-0.5">
              {partner.dotsScore ? partner.dotsScore.toFixed(0) : '—'}
              {partner.intensityPct ? ` · ${partner.intensityPct}%` : ''}
            </div>
            {myDots > 0 && partner.dotsScore ? (
              <div className="font-mono text-[9px] luma-muted">
                Вы: {myDots.toFixed(0)}
              </div>
            ) : null}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
          <div
            className="h-full rounded-full bg-emerald-400 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* Smart Plate Delta for Partner's Weight */}
        {plateDelta && (
          <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-400/25 text-[11px]">
            <div className="font-semibold text-emerald-200">
              Перестановка на вес {partner.name} ({partner.weightKg} кг)
            </div>
            <div className="font-mono text-[10px] text-emerald-300/90 mt-0.5">{plateDelta.summary}</div>
          </div>
        )}

        {/* PR / Heavy Set Banner */}
        {partner.prBanner && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-400/10 border border-amber-400/30 text-[11px] font-semibold text-amber-200">
            <span className="truncate">{partner.prBanner}</span>
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('heavy', hapticsEnabled);
                onSendNudge('С новым рекордом!');
              }}
              className="px-2.5 py-1 rounded-lg bg-amber-400/20 text-amber-100 text-[10px] font-bold shrink-0 active:scale-95 transition-transform"
            >
              Поздравить
            </button>
          </div>
        )}

        {/* Tactical Haptic Nudges (Customizable) + Fixed One-Bar Turn Pass */}
        <div className="space-y-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {customNudges.map((label, idx) => (
              <button
                key={`${idx}-${label}`}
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
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('light', hapticsEnabled);
                setDraftNudges([...customNudges]);
                setIsEditingNudges((prev) => !prev);
              }}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold transition-all active:scale-95 ${
                isEditingNudges ? 'ic-mono-pill-active luma-title' : 'slate-well luma-muted hover:opacity-100'
              }`}
              title="Изменить фразы"
            >
              {isEditingNudges ? 'Готово' : 'Изм.'}
            </button>
          {isOneBarActive && (
            <button
              type="button"
              onClick={() => {
                NativeiOSBridge.haptic('heavy', hapticsEnabled);
                onPassTurn(isMyTurn ? partner.name : myName.trim() || 'Атлет');
              }}
              className={`ml-auto px-3 py-1.5 rounded-xl text-[11px] font-semibold active:scale-95 transition-all ${
                isMyTurn
                  ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200'
                  : 'luma-primary-btn'
              }`}
            >
              {isMyTurn ? `Передать ${partner.name}` : 'Забрать штангу'}
            </button>
          )}
          </div>

          {isEditingNudges && (
            <div className="slate-well rounded-2xl p-2.5 space-y-2 border border-white/[0.08] animate-cascade">
              <div className="grid grid-cols-2 gap-1.5">
                {draftNudges.map((val, idx) => (
                  <input
                    key={idx}
                    type="text"
                    maxLength={24}
                    value={val}
                    onChange={(e) => {
                      const next = [...draftNudges];
                      next[idx] = e.target.value;
                      setDraftNudges(next);
                    }}
                    placeholder={DEFAULT_TACTICAL_NUDGES[idx]}
                    className="w-full rounded-xl bg-black/25 border border-white/[0.08] px-2.5 py-1.5 text-[11px] luma-title placeholder:opacity-40 focus:outline-none focus:border-emerald-400/50"
                  />
                ))}
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', hapticsEnabled);
                    const def = [...DEFAULT_TACTICAL_NUDGES];
                    setDraftNudges(def);
                    setCustomNudges(def);
                    try {
                      localStorage.removeItem(NUDGES_STORAGE_KEY);
                    } catch {}
                    setIsEditingNudges(false);
                  }}
                  className="px-2.5 py-1 rounded-lg text-[10px] font-semibold luma-muted hover:opacity-100"
                >
                  Сбросить
                </button>
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('medium', hapticsEnabled);
                    saveCustomNudges();
                  }}
                  className="px-3 py-1 rounded-lg luma-primary-btn text-[11px] font-semibold active:scale-95 transition-transform"
                >
                  Сохранить
                </button>
              </div>
            </div>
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
          className="animate-cascade max-w-sm w-full rounded-3xl bg-[var(--ic-sheet-bg)] border border-[var(--ic-status-done-border)] px-6 py-5 text-center shadow-[var(--ic-nav-shadow)] backdrop-blur-xl"
        >
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--ic-status-done-bg)] border border-[var(--ic-status-done-border)] font-mono text-[10px] font-bold text-[var(--ic-status-done-ink)] mb-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--ic-status-done-ink)] animate-pulse" />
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
    <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[72] w-[calc(100%-2rem)] max-w-sm pointer-events-auto">
      <button
        type="button"
        key={`dock-nudge-${lastNudge.at}`}
        onClick={() => {
          NativeiOSBridge.haptic('light', hapticsEnabled);
          coopStore.setLastNudge(null);
        }}
        className="w-full animate-cascade rounded-2xl bg-[var(--ic-sheet-bg)] border border-[var(--ic-status-done-border)] px-4 py-3 shadow-[var(--ic-nav-shadow)] backdrop-blur-xl flex items-center justify-between gap-3 text-left active:scale-[0.98] transition-transform"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {dockIconNode || (
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--ic-status-done-ink)] animate-pulse shrink-0" />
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
