import React, { useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { DownloadIcon, UploadIcon, UsersIcon } from '../../components/Icons';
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
import { FullBackupPayload, IOSSettings } from '../../types';
import {
  generateUniqueSyncCode,
  getPeerAvatarStyle,
  type UserProfile,
} from '../../utils/appHelpers';

export interface CloudCoopSheetProps {
  isCloudSheetOpen: boolean;
  setIsCloudSheetOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSheetDragRatio: React.Dispatch<React.SetStateAction<number>>;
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
  iosSettings: IOSSettings;
  showToast: (msg: string, ms?: number) => void;
}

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
  iosSettings,
  showToast,
}) => {
  const [cloudLinkEmail, setCloudLinkEmail] = useState('');
  const [cloudLinkLoading, setCloudLinkLoading] = useState(false);

  return (
      <BottomSheet
        isOpen={isCloudSheetOpen}
        onClose={() => setIsCloudSheetOpen(false)}
        onDragProgress={setSheetDragRatio}
        title="Облако Supabase & Co-op Зал"
        subtitle={isCloudConfigured() ? `Профиль: ${userProfile.name} · Realtime` : 'Требуются ключи Supabase в Vercel'}
        hapticsEnabled={iosSettings.hapticsEnabled}
      >
        <div className="space-y-3.5 mt-2 text-xs">
          {/* Cross-device account linking (Email Magic Link) */}
          <div className="p-3 rounded-2xl slate-well space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-300">Аккаунт между устройствами</span>
              <span className="text-[10px] font-mono text-slate-400">
                {cloudAccount?.email
                  ? cloudAccount.email
                  : cloudAccount?.userId
                    ? `Гость · ${cloudAccount.userId.slice(0, 6)}`
                    : 'Локально'}
              </span>
            </div>
            {cloudAccount?.email ? (
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[11px] text-emerald-300">Привязан к почте ✓</span>
                <button
                  onClick={async () => {
                    await signOutCloudAccount();
                    setCloudAccount(null);
                    setCloudStatus('Вышли из облачного аккаунта.');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 text-slate-300 text-[11px] font-semibold active:scale-95"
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
                  className="flex-1 bg-slate-950/80 border border-slate-400/15 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none"
                />
                <button
                  disabled={cloudLinkLoading}
                  onClick={async () => {
                    setCloudLinkLoading(true);
                    const res = await sendCloudEmailLink(cloudLinkEmail);
                    setCloudLinkLoading(false);
                    setCloudStatus(res.message);
                    if (res.ok) setCloudLinkEmail('');
                  }}
                  className="px-3 py-2 rounded-xl bg-sky-400 text-slate-950 font-extrabold text-[11px] active:scale-95 disabled:opacity-50"
                >
                  {cloudLinkLoading ? '...' : 'Привязать'}
                </button>
              </div>
            )}
          </div>

          <div className="p-3 rounded-2xl slate-well space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] text-slate-400">Личный код облака (для бэкапа):</label>
              <button
                onClick={() => {
                  const nextCode = generateUniqueSyncCode();
                  setSyncCode(nextCode);
                  setUserProfile((p) => ({ ...p, syncCode: nextCode }));
                  setCloudStatus(`Новый личный код: ${nextCode}`);
                }}
                className="text-[10px] font-mono text-sky-300 hover:underline"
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
              className="w-full bg-slate-950/80 border border-slate-400/15 rounded-xl px-3 py-2 font-mono text-xs text-sky-300 focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={async () => {
                  setCloudStatus('Отправка в облако...');
                  const res = await pushBackupToCloud(syncCode, buildCurrentPayload());
                  setCloudStatus(res.ok ? 'Сохранено в Supabase ✓' : res.error || 'Ошибка');
                }}
                className="py-2.5 rounded-xl bg-sky-400 text-slate-950 font-extrabold active:scale-95"
              >
                <span className="inline-flex items-center justify-center gap-1.5"><UploadIcon className="w-3.5 h-3.5" /><span>Выгрузить</span></span>
              </button>
              <button
                onClick={async () => {
                  setCloudStatus('Загрузка из облака...');
                  const res = await pullBackupFromCloud(syncCode);
                  if (res.ok && res.payload) {
                    await applyBackupPayload(res.payload, 'Загрузка из Supabase');
                    setCloudStatus('Данные загружены с облака ✓');
                  } else {
                    setCloudStatus(res.error || 'Ошибка');
                  }
                }}
                className="py-2.5 rounded-xl bg-slate-900 text-slate-100 font-bold active:scale-95"
              >
                <span className="inline-flex items-center justify-center gap-1.5"><DownloadIcon className="w-3.5 h-3.5" /><span>Загрузить</span></span>
              </button>
            </div>
          </div>

          <div className="p-3 rounded-2xl slate-well space-y-2.5">
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Код общей Co-op комнаты (с друзьями):</label>
              <input
                type="text"
                disabled={isInLiveRoom}
                value={coopRoomCode}
                onChange={(e) => setCoopRoomCode(e.target.value)}
                placeholder="gym-bros"
                className="w-full bg-slate-950/80 border border-slate-400/15 rounded-xl px-3 py-2 font-mono text-xs text-emerald-300 focus:outline-none disabled:opacity-50"
              />
            </div>

            <button
              onClick={handleToggleLiveRoom}
              className={`w-full py-3 rounded-xl font-extrabold active:scale-95 transition-all ${
                isInLiveRoom ? 'bg-emerald-400 text-slate-950' : 'bg-slate-900 border border-emerald-400/35 text-emerald-300'
              }`}
            >
              <span className="inline-flex items-center justify-center gap-2">
                <UsersIcon className="w-4 h-4" />
                <span>{isInLiveRoom ? 'В Live-зале (Отключиться)' : 'Войти в Co-op зал с другом'}</span>
              </span>
            </button>

            {isInLiveRoom && (
              <div className="space-y-2.5 pt-1">
                {/* Live Tonnage Tug-of-War Duel */}
                {(() => {
                  const rival = livePeers.find((p) => p.name !== (userProfile.name.trim() || 'Атлет')) || livePeers[0];
                  if (!rival) return null;
                  const myT = Math.max(0, dayTonnage);
                  const rivalT = Math.max(0, rival.tonnageKg || 0);
                  const sumT = Math.max(1, myT + rivalT);
                  const myPct = Math.max(12, Math.min(88, Math.round((myT / sumT) * 100)));
                  return (
                    <div className="p-2.5 rounded-xl bg-slate-950/80 border border-white/[0.06] space-y-1.5">
                      <div className="flex items-center justify-between font-mono text-[10px]">
                        <span className="text-sky-300 font-bold">Ты · {myT} кг</span>
                        <span className="text-slate-500 uppercase tracking-wider">Дуэль тоннажа</span>
                        <span className="text-slate-200 font-bold">{rival.name.slice(0, 10)} · {rivalT} кг</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden flex">
                        <div
                          style={{ width: `${myPct}%`, backgroundColor: '#c8f550' }}
                          className="h-full transition-all duration-500"
                        />
                      </div>
                    </div>
                  );
                })()}

                {/* 3 Quick Reactions */}
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { emoji: '🔥', label: 'Огонь!' },
                    { emoji: '⚡', label: 'Лёгкий вес' },
                    { emoji: '🦾', label: 'Машина' },
                  ].map((r) => (
                    <button
                      key={r.label}
                      onClick={() => {
                        NativeiOSBridge.haptic('medium', iosSettings.hapticsEnabled);
                        NativeiOSBridge.playTick(iosSettings.soundEffectsEnabled);
                        liveRoomRef.current?.sendReaction(r.emoji, r.label);
                        showToast(`Отправлено в зал: ${r.emoji} ${r.label}`, 2200);
                      }}
                      className="py-2 px-2 rounded-xl bg-slate-950/80 hover:bg-slate-900 border border-white/[0.07] text-[11px] font-semibold text-slate-200 active:scale-95 transition-transform"
                    >
                      {r.emoji} {r.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {livePeers.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {livePeers.map((p, i) => {
                  const av = getPeerAvatarStyle(p.name);
                  return (
                    <div key={i} className="p-2.5 rounded-xl bg-slate-950/75 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={`w-7 h-7 rounded-lg ${av.bg} ${av.text} font-mono text-xs font-extrabold flex items-center justify-center shrink-0`}>
                          {av.initial}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-100 truncate">{p.name}</div>
                          <div className="text-[10px] text-slate-400 truncate">{p.exercise}</div>
                        </div>
                      </div>
                      <div className="font-mono text-xs text-emerald-300 shrink-0">
                        {p.weightKg ? `${p.weightKg} кг × ${p.reps}` : `${p.completedSets}/${p.totalSets}`}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {cloudStatus && (
            <div className="p-2.5 rounded-xl slate-well font-mono text-[11px] text-sky-300">{cloudStatus}</div>
          )}
        </div>
      </BottomSheet>

  );
};
