import React, { useEffect, useRef, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';
import { useEdgeSwipeBack } from '../hooks/useEdgeSwipeBack';
import {
  deleteVaultMedia,
  isOpfsSupported,
  listVaultMedia,
  readVaultMediaObjectUrl,
  saveMediaToVault,
  VaultMediaItem,
} from '../storage/opfsVault';
import { CameraIcon, ChevronLeftIcon, CloseIcon, PauseIcon, PlayIcon, TrashIcon } from './Icons';

interface LabVaultModalProps {
  isOpen: boolean;
  initialTab?: 'video' | 'photos';
  onClose: () => void;
  hapticsEnabled: boolean;
  showToast: (msg: string, ms?: number) => void;
}

export const LabVaultModal: React.FC<LabVaultModalProps> = ({
  isOpen,
  initialTab = 'video',
  onClose,
  hapticsEnabled,
  showToast,
}) => {
  const [tab, setTab] = useState<'video' | 'photos'>(initialTab);
  const [items, setItems] = useState<VaultMediaItem[]>([]);

  // A/B Video Compare state
  const [videoAId, setVideoAId] = useState<string>('');
  const [videoBId, setVideoBId] = useState<string>('');
  const [videoAUrl, setVideoAUrl] = useState<string | null>(null);
  const [videoBUrl, setVideoBUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(0.5);
  const videoARef = useRef<HTMLVideoElement | null>(null);
  const videoBRef = useRef<HTMLVideoElement | null>(null);

  // Photo Timeline + Ghost Overlay + Before/After Split Curtain state
  const [photoBeforeId, setPhotoBeforeId] = useState<string>('');
  const [photoAfterId, setPhotoAfterId] = useState<string>('');
  const [photoBeforeUrl, setPhotoBeforeUrl] = useState<string | null>(null);
  const [photoAfterUrl, setPhotoAfterUrl] = useState<string | null>(null);
  const [splitPct, setSplitPct] = useState<number>(50);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [ghostOpacity, setGhostOpacity] = useState<number>(0.36);
  const [cameraError, setCameraError] = useState('');
  const camVideoRef = useRef<HTMLVideoElement | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCam = () => {
    camStreamRef.current?.getTracks().forEach((t) => t.stop());
    camStreamRef.current = null;
    setCameraOpen(false);
  };

  const edgeSwipe = useEdgeSwipeBack({
    enabled: isOpen,
    onBack: () => {
      stopCam();
      onClose();
    },
    hapticsEnabled,
  });

  useEffect(() => {
    if (!isOpen) {
      stopCam();
      return;
    }
    setTab(initialTab);
    const all = listVaultMedia();
    setItems(all);
    const vids = all.filter((i) => i.kind === 'video');
    const photos = all.filter((i) => i.kind === 'photo');
    if (vids.length >= 1) setVideoAId((prev) => prev || vids[0].id);
    if (vids.length >= 2) setVideoBId((prev) => prev || vids[1].id);
    if (photos.length >= 1) setPhotoAfterId((prev) => prev || photos[0].id);
    if (photos.length >= 2) setPhotoBeforeId((prev) => prev || photos[photos.length - 1].id);
  }, [isOpen, initialTab]);

  // Load selected media Object URLs safely with revoke cleanup
  useEffect(() => {
    let alive = true;
    let created: string | null = null;
    const item = items.find((x) => x.id === videoAId);
    if (!item) {
      setVideoAUrl(null);
      return;
    }
    void readVaultMediaObjectUrl(item).then((u) => {
      if (!alive) {
        if (u) URL.revokeObjectURL(u);
        return;
      }
      created = u;
      setVideoAUrl(u);
    });
    return () => {
      alive = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [videoAId, items]);

  useEffect(() => {
    let alive = true;
    let created: string | null = null;
    const item = items.find((x) => x.id === videoBId);
    if (!item) {
      setVideoBUrl(null);
      return;
    }
    void readVaultMediaObjectUrl(item).then((u) => {
      if (!alive) {
        if (u) URL.revokeObjectURL(u);
        return;
      }
      created = u;
      setVideoBUrl(u);
    });
    return () => {
      alive = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [videoBId, items]);

  useEffect(() => {
    let alive = true;
    let created: string | null = null;
    const item = items.find((x) => x.id === photoBeforeId);
    if (!item) {
      setPhotoBeforeUrl(null);
      return;
    }
    void readVaultMediaObjectUrl(item).then((u) => {
      if (!alive) {
        if (u) URL.revokeObjectURL(u);
        return;
      }
      created = u;
      setPhotoBeforeUrl(u);
    });
    return () => {
      alive = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [photoBeforeId, items]);

  useEffect(() => {
    let alive = true;
    let created: string | null = null;
    const item = items.find((x) => x.id === photoAfterId);
    if (!item) {
      setPhotoAfterUrl(null);
      return;
    }
    void readVaultMediaObjectUrl(item).then((u) => {
      if (!alive) {
        if (u) URL.revokeObjectURL(u);
        return;
      }
      created = u;
      setPhotoAfterUrl(u);
    });
    return () => {
      alive = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [photoAfterId, items]);

  useEffect(() => {
    if (videoARef.current) videoARef.current.playbackRate = speed;
    if (videoBRef.current) videoBRef.current.playbackRate = speed;
  }, [speed, videoAUrl, videoBUrl]);

  if (!isOpen) return null;

  const videos = items.filter((i) => i.kind === 'video');
  const photos = items.filter((i) => i.kind === 'photo');

  const toggleSyncPlay = () => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    const va = videoARef.current;
    const vb = videoBRef.current;
    if (isPlaying) {
      va?.pause();
      vb?.pause();
      setIsPlaying(false);
    } else {
      if (va) {
        va.playbackRate = speed;
        void va.play().catch(() => {});
      }
      if (vb) {
        vb.playbackRate = speed;
        void vb.play().catch(() => {});
      }
      setIsPlaying(true);
    }
  };

  const stepFrame = (deltaSec: number) => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    const va = videoARef.current;
    const vb = videoBRef.current;
    if (va) {
      va.pause();
      va.currentTime = Math.max(0, (va.currentTime || 0) + deltaSec);
    }
    if (vb) {
      vb.pause();
      vb.currentTime = Math.max(0, (vb.currentTime || 0) + deltaSec);
    }
    setIsPlaying(false);
  };

  const handleOpenGhostCamera = async () => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Камера недоступна — загрузи фото из галереи');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1080 }, height: { ideal: 1440 } },
        audio: false,
      });
      camStreamRef.current = stream;
      setCameraOpen(true);
      window.setTimeout(() => {
        if (camVideoRef.current) {
          camVideoRef.current.srcObject = stream;
          void camVideoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError('Нет доступа к камере — можно выбрать фото из галереи');
    }
  };

  const handleCaptureGhostPhoto = async () => {
    const vid = camVideoRef.current;
    if (!vid || vid.videoWidth <= 0) return;
    NativeiOSBridge.haptic('medium', hapticsEnabled);
    const canvas = document.createElement('canvas');
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(vid, 0, 0);
    canvas.toBlob(
      async (blob) => {
        if (!blob) return;
        const dateLabel = new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
        const saved = await saveMediaToVault(blob, `Форма · ${dateLabel}`, 'photo');
        const next = listVaultMedia();
        setItems(next);
        setPhotoAfterId(saved.id);
        if (!photoBeforeId && photos.length > 0) {
          setPhotoBeforeId(photos[photos.length - 1].id);
        }
        stopCam();
        showToast('Фото сохранено в приватный OPFS-сейф ✓', 2500);
      },
      'image/jpeg',
      0.86
    );
  };

  const handleUploadPhotoFile = async (file?: File) => {
    if (!file) return;
    NativeiOSBridge.haptic('medium', hapticsEnabled);
    const dateLabel = new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
    const saved = await saveMediaToVault(file, `Форма · ${dateLabel}`, 'photo');
    const next = listVaultMedia();
    setItems(next);
    setPhotoAfterId(saved.id);
    if (!photoBeforeId && photos.length > 0) {
      setPhotoBeforeId(photos[photos.length - 1].id);
    }
    showToast('Фото добавлено в OPFS-сейф ✓', 2400);
  };

  const handleDeleteItem = async (item: VaultMediaItem) => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    const next = await deleteVaultMedia(item);
    setItems(next);
    if (videoAId === item.id) setVideoAId('');
    if (videoBId === item.id) setVideoBId('');
    if (photoBeforeId === item.id) setPhotoBeforeId('');
    if (photoAfterId === item.id) setPhotoAfterId('');
  };

  return (
    <div
      {...edgeSwipe.handlers}
      style={{ backgroundColor: 'var(--ic-surface)', ...edgeSwipe.style }}
      className="fixed inset-0 z-[96] flex flex-col pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]"
    >
      {edgeSwipe.dragX > 10 && (
        <div
          aria-hidden="true"
          style={{ opacity: Math.min(1, edgeSwipe.dragX / 72) }}
          className="ic-edge-swipe-pill fixed left-2 top-1/2 -translate-y-1/2 z-50 pointer-events-none"
        >
          <ChevronLeftIcon className="w-4 h-4" />
        </div>
      )}

      {/* Header */}
      <div className="max-w-xl w-full mx-auto px-4 pb-3 flex items-center justify-between gap-3 border-b border-[var(--ic-card-border)]">
        <div className="min-w-0">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] ic-signal-text font-semibold">
            ЛАБОРАТОРИЯ · {isOpfsSupported() ? 'OPFS VAULT' : 'LOCAL VAULT'}
          </div>
          <h2 className="text-lg font-semibold luma-title tracking-[-0.02em] truncate">
            {tab === 'video' ? 'Сравнение техники A / B' : 'Фото-таймлайн формы'}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => {
            NativeiOSBridge.haptic('light', hapticsEnabled);
            stopCam();
            onClose();
          }}
          aria-label="Закрыть лабораторию"
          className="w-9 h-9 rounded-full luma-surface-pill flex items-center justify-center active:scale-90 transition-transform shrink-0"
        >
          <CloseIcon className="w-4 h-4" />
        </button>
      </div>

      {/* Mode Switcher */}
      <div className="max-w-xl w-full mx-auto px-4 pt-3">
        <div className="slate-well rounded-full p-1 grid grid-cols-2 gap-1 border border-[var(--ic-card-border)]">
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              stopCam();
              setTab('video');
            }}
            className={`py-1.5 rounded-full text-xs font-semibold transition-all ${
              tab === 'video' ? 'ic-mono-pill-active luma-title' : 'luma-muted'
            }`}
          >
            Видео A/B ({videos.length})
          </button>
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setTab('photos');
            }}
            className={`py-1.5 rounded-full text-xs font-semibold transition-all ${
              tab === 'photos' ? 'ic-mono-pill-active luma-title' : 'luma-muted'
            }`}
          >
            Фото «До/После» ({photos.length})
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto ios-scroll-container max-w-xl w-full mx-auto px-4 py-4 space-y-4">
        {tab === 'video' ? (
          <>
            {videos.length === 0 ? (
              <div className="slate-card rounded-[20px] p-6 text-center space-y-2">
                <div className="text-sm font-semibold luma-title">В сейфе пока нет видео подходов</div>
                <p className="text-xs luma-muted">
                  Запиши подход через HUD-камеру и нажми «В сейф» — здесь можно синхронно сравнивать два подхода покадрово.
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div className="slate-card rounded-2xl overflow-hidden bg-black aspect-[9/14] relative">
                    {videoAUrl ? (
                      <video ref={videoARef} src={videoAUrl} playsInline loop muted className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[11px] luma-muted">Выбери видео A</div>
                    )}
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/70 text-[10px] font-mono text-white">A</span>
                  </div>
                  <div className="slate-card rounded-2xl overflow-hidden bg-black aspect-[9/14] relative">
                    {videoBUrl ? (
                      <video ref={videoBRef} src={videoBUrl} playsInline loop muted className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[11px] luma-muted">Выбери видео B</div>
                    )}
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/70 text-[10px] font-mono text-white">B</span>
                  </div>
                </div>

                {/* Sync Transport Bar */}
                <div className="slate-card rounded-2xl p-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={toggleSyncPlay}
                      className="w-9 h-9 rounded-full luma-primary-btn flex items-center justify-center active:scale-90 transition-transform"
                      aria-label={isPlaying ? 'Пауза' : 'Воспроизвести'}
                    >
                      {isPlaying ? <PauseIcon className="w-4 h-4" /> : <PlayIcon className="w-4 h-4 ml-0.5 fill-current" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => stepFrame(-1 / 30)}
                      className="px-2.5 py-1.5 rounded-xl luma-surface-tile font-mono text-[11px] luma-title active:scale-95"
                    >
                      −1к
                    </button>
                    <button
                      type="button"
                      onClick={() => stepFrame(1 / 30)}
                      className="px-2.5 py-1.5 rounded-xl luma-surface-tile font-mono text-[11px] luma-title active:scale-95"
                    >
                      +1к
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    {[0.25, 0.5, 1].map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => {
                          NativeiOSBridge.haptic('light', hapticsEnabled);
                          setSpeed(sp);
                        }}
                        className={`px-2 py-1 rounded-lg font-mono text-[10.5px] font-semibold ${
                          speed === sp ? 'bg-[var(--ic-accent)] text-[var(--ic-accent-fg)]' : 'luma-surface-tile luma-muted'
                        }`}
                      >
                        {sp}×
                      </button>
                    ))}
                  </div>
                </div>

                {/* Video Slot Picker */}
                <div className="space-y-1.5">
                  {videos.map((v) => (
                    <div key={v.id} className="slate-well rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium luma-title truncate">{v.title}</div>
                        <div className="font-mono text-[10px] luma-muted">
                          {v.createdAt.slice(0, 10)} · {(v.sizeBytes / (1024 * 1024)).toFixed(1)} МБ
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setVideoAId(v.id)}
                          className={`px-2 py-1 rounded-lg font-mono text-[10px] font-bold ${
                            videoAId === v.id ? 'bg-[var(--ic-accent)] text-[var(--ic-accent-fg)]' : 'luma-surface-tile luma-muted'
                          }`}
                        >
                          A
                        </button>
                        <button
                          type="button"
                          onClick={() => setVideoBId(v.id)}
                          className={`px-2 py-1 rounded-lg font-mono text-[10px] font-bold ${
                            videoBId === v.id ? 'bg-[var(--ic-accent)] text-[var(--ic-accent-fg)]' : 'luma-surface-tile luma-muted'
                          }`}
                        >
                          B
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteItem(v)}
                          aria-label="Удалить видео"
                          className="p-1.5 rounded-lg luma-muted hover:text-rose-400"
                        >
                          <TrashIcon className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        ) : (
          <>
            {/* Camera with Ghost Overlay */}
            {cameraOpen ? (
              <div className="slate-card rounded-[20px] overflow-hidden space-y-3 p-3">
                <div className="relative rounded-2xl overflow-hidden bg-black aspect-[3/4]">
                  <video ref={camVideoRef} playsInline muted className="w-full h-full object-cover" />
                  {photoAfterUrl && (
                    <img
                      src={photoAfterUrl}
                      alt=""
                      style={{ opacity: ghostOpacity }}
                      className="pointer-events-none absolute inset-0 w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-black/65 font-mono text-[10px] text-white">
                    GHOST OVERLAY · {Math.round(ghostOpacity * 100)}%
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono luma-muted">Силуэт</span>
                  <input
                    type="range"
                    min={0}
                    max={0.75}
                    step={0.05}
                    value={ghostOpacity}
                    onTouchStart={(e) => e.stopPropagation()}
                    onChange={(e) => setGhostOpacity(parseFloat(e.target.value))}
                    className="flex-1 accent-[var(--ic-accent)] touch-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={stopCam}
                    className="py-2.5 rounded-xl luma-surface-tile text-xs font-medium luma-title"
                  >
                    Отмена
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCaptureGhostPhoto()}
                    className="py-2.5 rounded-xl luma-primary-btn text-xs font-semibold active:scale-95"
                  >
                    Снять фото
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleOpenGhostCamera()}
                  className="flex-1 py-2.5 px-3 rounded-xl luma-primary-btn text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95"
                >
                  <CameraIcon className="w-4 h-4" />
                  <span>Снять с Ghost-силуэтом</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="py-2.5 px-3.5 rounded-xl luma-surface-tile text-xs font-medium luma-title active:scale-95"
                >
                  Галерея
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleUploadPhotoFile(e.target.files?.[0])}
                />
              </div>
            )}

            {cameraError && <div className="text-[11px] luma-muted px-1">{cameraError}</div>}

            {/* Interactive Before/After Curtain */}
            {photoBeforeUrl && photoAfterUrl ? (
              <div className="slate-card rounded-[20px] p-3 space-y-2.5">
                <div className="relative rounded-2xl overflow-hidden bg-black aspect-[3/4] select-none">
                  <img src={photoAfterUrl} alt="После" className="w-full h-full object-cover" />
                  <div
                    style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                    className="absolute inset-0"
                  >
                    <img src={photoBeforeUrl} alt="До" className="w-full h-full object-cover" />
                  </div>
                  <div
                    style={{ left: `${splitPct}%` }}
                    className="pointer-events-none absolute inset-y-0 w-[2px] bg-[var(--ic-accent)]"
                  />
                  <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/70 font-mono text-[10px] text-white">
                    ДО
                  </span>
                  <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-black/70 font-mono text-[10px] text-white">
                    ПОСЛЕ
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={splitPct}
                  onTouchStart={(e) => e.stopPropagation()}
                  onChange={(e) => setSplitPct(Number(e.target.value))}
                  aria-label="Шторка сравнения До и После"
                  className="w-full accent-[var(--ic-accent)] touch-none"
                />
              </div>
            ) : (
              <div className="slate-card rounded-[20px] p-5 text-center space-y-1.5">
                <div className="text-xs font-semibold luma-title">
                  {photos.length === 0 ? 'Добавь первое фото формы' : 'Добавь второе фото для шторки «До / После»'}
                </div>
                <p className="text-[11px] luma-muted">
                  Все снимки хранятся строго локально в приватном OPFS-хранилище iPhone и никогда не уходят в облако.
                </p>
              </div>
            )}

            {photos.length > 0 && (
              <div className="space-y-1.5">
                {photos.map((p) => (
                  <div key={p.id} className="slate-well rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium luma-title truncate">{p.title}</div>
                      <div className="font-mono text-[10px] luma-muted">{p.createdAt.slice(0, 10)}</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPhotoBeforeId(p.id)}
                        className={`px-2 py-1 rounded-lg font-mono text-[10px] font-bold ${
                          photoBeforeId === p.id ? 'bg-[var(--ic-accent)] text-[var(--ic-accent-fg)]' : 'luma-surface-tile luma-muted'
                        }`}
                      >
                        До
                      </button>
                      <button
                        type="button"
                        onClick={() => setPhotoAfterId(p.id)}
                        className={`px-2 py-1 rounded-lg font-mono text-[10px] font-bold ${
                          photoAfterId === p.id ? 'bg-[var(--ic-accent)] text-[var(--ic-accent-fg)]' : 'luma-surface-tile luma-muted'
                        }`}
                      >
                        После
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteItem(p)}
                        aria-label="Удалить фото"
                        className="p-1.5 rounded-lg luma-muted hover:text-rose-400"
                      >
                        <TrashIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
