import React, { useEffect, useRef, useState } from 'react';
import { FilesetResolver, PoseLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';
import { NativeiOSBridge } from '../engine/iosBridge';
import { useEdgeSwipeBack } from '../hooks/useEdgeSwipeBack';
import { ChevronLeftIcon } from './Icons';
import { subscribeAppLifecycle } from '../utils/ios-lifecycle';

interface FormCheckVisionProps {
  isOpen: boolean;
  onClose: () => void;
  hapticsEnabled: boolean;
}

interface VbtMetrics {
  kneeAngleDeg: number;
  shoulderTiltDeg: number;
  valgusAlert: boolean;
  depthStatus: 'Стоим' | 'Недосед' | 'Параллель ✓' | 'Глубоко ✓';
  repsCount: number;
  lastRepVelocity: number;
  bestRepVelocity: number;
  velocityLossPct: number;
  barDriftCm: number;
  fatigueWarning: boolean;
}

interface PathPoint {
  x: number;
  y: number;
  driftOk: boolean;
}

function calcAngle(a: NormalizedLandmark, b: NormalizedLandmark, c: NormalizedLandmark): number {
  const rad = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
  let deg = Math.abs((rad * 180) / Math.PI);
  if (deg > 180) deg = 360 - deg;
  return Math.round(deg);
}

const POSE_CONNECTIONS: [number, number][] = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
];

const VBT_PATH_CAP = 52;

export const FormCheckVision: React.FC<FormCheckVisionProps> = ({ isOpen, onClose, hapticsEnabled }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const trackPointRef = useRef<'wrists' | 'shoulders'>('wrists');
  const hapticsEnabledRef = useRef(hapticsEnabled);
  const noticeTimerRef = useRef<number | null>(null);
  const lastMetricsRef = useRef<VbtMetrics>({
    kneeAngleDeg: 180,
    shoulderTiltDeg: 0,
    valgusAlert: false,
    depthStatus: 'Стоим',
    repsCount: 0,
    lastRepVelocity: 0,
    bestRepVelocity: 0,
    velocityLossPct: 0,
    barDriftCm: 0,
    fatigueWarning: false,
  });
  const [status, setStatus] = useState<string>('Загрузка GPU-модели MediaPipe...');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [trackPoint, setTrackPoint] = useState<'wrists' | 'shoulders'>('wrists');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<VbtMetrics>(lastMetricsRef.current);

  trackPointRef.current = trackPoint;
  hapticsEnabledRef.current = hapticsEnabled;

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
    };
  }, []);

  const vbtStateRef = useRef({
    path: Array.from({ length: VBT_PATH_CAP }, () => ({ x: 0, y: 0, driftOk: true })) as PathPoint[],
    pathHead: 0,
    pathCount: 0,
    phase: 'top' as 'top' | 'descending' | 'bottom' | 'ascending',
    topY: 0,
    bottomY: 0,
    ascendStartTs: 0,
    anchorX: 0,
    repsCount: 0,
    bestRepVelocity: 0,
    lastRepVelocity: 0,
  });

  const resetVbtSet = () => {
    NativeiOSBridge.haptic('light', hapticsEnabledRef.current);
    const st = vbtStateRef.current;
    st.pathHead = 0;
    st.pathCount = 0;
    st.phase = 'top';
    st.topY = 0;
    st.bottomY = 0;
    st.ascendStartTs = 0;
    st.anchorX = 0;
    st.repsCount = 0;
    st.bestRepVelocity = 0;
    st.lastRepVelocity = 0;
    lastMetricsRef.current = {
      ...lastMetricsRef.current,
      repsCount: 0,
      lastRepVelocity: 0,
      bestRepVelocity: 0,
      velocityLossPct: 0,
      barDriftCm: 0,
      fatigueWarning: false,
    };
    setMetrics(lastMetricsRef.current);
  };

  const handleSaveSnapshot = () => {
    const video = videoRef.current;
    const overlay = canvasRef.current;
    if (!video || !overlay) return;
    const out = document.createElement('canvas');
    out.width = overlay.width || 640;
    out.height = overlay.height || 480;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, out.width, out.height);
    ctx.drawImage(overlay, 0, 0, out.width, out.height);

    // Stamp compact VBT telemetry badge onto exported PNG
    ctx.fillStyle = 'rgba(11, 13, 17, 0.82)';
    ctx.fillRect(14, out.height - 64, Math.min(out.width - 28, 360), 50);
    ctx.fillStyle = '#c8f550';
    ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(
      `IRON CORE VBT · ${metrics.repsCount} ПОВТ · ${metrics.lastRepVelocity.toFixed(2)} м/с · LOSS ${metrics.velocityLossPct}%`,
      24,
      out.height - 34
    );

    out.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `iron-core-vbt-${Date.now()}.png`;
      a.click();
      URL.revokeObjectURL(url);
      NativeiOSBridge.haptic('success', hapticsEnabledRef.current);
      setSavedNotice('Кадр с траекторией сохранён');
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      noticeTimerRef.current = window.setTimeout(() => {
        noticeTimerRef.current = null;
        setSavedNotice(null);
      }, 2200);
    }, 'image/png');
  };

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    let isStarted = false;
    let isBgPaused = document.hidden;
    let stream: MediaStream | null = null;
    let landmarker: PoseLandmarker | null = null;
    let rafId = 0;
    let cachedCtx: CanvasRenderingContext2D | null = null;
    let cachedCtxCanvas: HTMLCanvasElement | null = null;
    let lastVideoTime = -1;

    const releaseResources = () => {
      if (landmarker) {
        landmarker.close();
        landmarker = null;
      }
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const loop = () => {
      rafId = 0;
      if (!active || isBgPaused || document.hidden || !videoRef.current || !canvasRef.current || !landmarker) {
        return;
      }
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        const nextW = video.videoWidth || 640;
        const nextH = video.videoHeight || 480;
        if (canvas.width !== nextW || canvas.height !== nextH) {
          canvas.width = nextW;
          canvas.height = nextH;
        }
        if (cachedCtxCanvas !== canvas) {
          cachedCtxCanvas = canvas;
          cachedCtx = canvas.getContext('2d');
        }
        const ctx = cachedCtx;
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          const nowMs = performance.now();
          const result = landmarker.detectForVideo(video, nowMs);
          const lm = result.landmarks?.[0];

          if (lm && lm.length >= 29) {
            const lShoulder = lm[11];
            const rShoulder = lm[12];
            const lWrist = lm[15];
            const rWrist = lm[16];
            const lHip = lm[23];
            const rHip = lm[24];
            const lKnee = lm[25];
            const rKnee = lm[26];
            const lAnkle = lm[27];
            const rAnkle = lm[28];

            const leftKneeDeg = calcAngle(lHip, lKnee, lAnkle);
            const rightKneeDeg = calcAngle(rHip, rKnee, rAnkle);
            const kneeAngleDeg = Math.round((leftKneeDeg + rightKneeDeg) / 2);

            const shoulderTiltDeg = Math.round(
              Math.abs((Math.atan2(rShoulder.y - lShoulder.y, rShoulder.x - lShoulder.x) * 180) / Math.PI)
            );

            const ankleSpan = Math.max(0.05, Math.abs(lAnkle.x - rAnkle.x));
            const kneeSpan = Math.abs(lKnee.x - rKnee.x);
            const valgusAlert = kneeAngleDeg < 140 && kneeSpan < ankleSpan * 0.72;

            let depthStatus: VbtMetrics['depthStatus'] = 'Стоим';
            if (kneeAngleDeg <= 88) depthStatus = 'Глубоко ✓';
            else if (kneeAngleDeg <= 106) depthStatus = 'Параллель ✓';
            else if (kneeAngleDeg <= 145) depthStatus = 'Недосед';

            // VBT Bar Path & Velocity Tracking
            const tp = trackPointRef.current;
            const barX = tp === 'wrists' ? (lWrist.x + rWrist.x) / 2 : (lShoulder.x + rShoulder.x) / 2;
            const barY = tp === 'wrists' ? (lWrist.y + rWrist.y) / 2 : (lShoulder.y + rShoulder.y) / 2;
            const torsoNorm = Math.max(
              0.12,
              Math.hypot(
                (lShoulder.x + rShoulder.x) / 2 - (lHip.x + rHip.x) / 2,
                (lShoulder.y + rShoulder.y) / 2 - (lHip.y + rHip.y) / 2
              )
            );
            // Calibrate normalized coordinates to meters (~0.55m average torso height)
            const metersPerUnit = 0.55 / torsoNorm;

            const st = vbtStateRef.current;
            if (st.pathCount === 0) {
              st.topY = barY;
              st.bottomY = barY;
              st.anchorX = barX;
            }

            const driftMeters = Math.abs(barX - st.anchorX) * metersPerUnit;
            const driftCm = Math.round(driftMeters * 100);
            const driftOk = driftCm <= 7;

            // Zero-GC ring buffer write
            const writeIdx = st.pathCount < VBT_PATH_CAP ? (st.pathHead + st.pathCount) % VBT_PATH_CAP : st.pathHead;
            const slot = st.path[writeIdx];
            slot.x = barX * canvas.width;
            slot.y = barY * canvas.height;
            slot.driftOk = driftOk;
            if (st.pathCount < VBT_PATH_CAP) {
              st.pathCount += 1;
            } else {
              st.pathHead = (st.pathHead + 1) % VBT_PATH_CAP;
            }

            // Rep state machine (Y grows downward in normalized video coords)
            const minRomNorm = torsoNorm * 0.28;
            if (st.phase === 'top') {
              if (barY < st.topY) st.topY = barY;
              if (barY > st.topY + minRomNorm * 0.45) {
                st.phase = 'descending';
                st.bottomY = barY;
                st.anchorX = barX;
              }
            } else if (st.phase === 'descending') {
              if (barY > st.bottomY) {
                st.bottomY = barY;
              } else if (st.bottomY - barY > minRomNorm * 0.18 && st.bottomY - st.topY > minRomNorm) {
                st.phase = 'ascending';
                st.ascendStartTs = nowMs;
              }
            } else if (st.phase === 'ascending') {
              if (barY <= st.topY + minRomNorm * 0.25) {
                const durationSec = Math.max(0.18, (nowMs - st.ascendStartTs) / 1000);
                const distMeters = (st.bottomY - barY) * metersPerUnit;
                const vel = Math.min(2.4, Math.max(0.1, Number((distMeters / durationSec).toFixed(2))));
                st.repsCount += 1;
                st.lastRepVelocity = vel;
                if (vel > st.bestRepVelocity) st.bestRepVelocity = vel;
                st.phase = 'top';
                st.topY = barY;
                NativeiOSBridge.haptic('medium', hapticsEnabledRef.current);
              }
            }

            const velocityLossPct =
              st.bestRepVelocity > 0 && st.lastRepVelocity > 0
                ? Math.max(0, Math.round(((st.bestRepVelocity - st.lastRepVelocity) / st.bestRepVelocity) * 100))
                : 0;
            const fatigueWarning = st.repsCount >= 2 && velocityLossPct >= 20;

            // Draw subtle skeleton
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = valgusAlert ? '#f43f5e' : 'rgba(255, 255, 255, 0.35)';
            for (let i = 0; i < POSE_CONNECTIONS.length; i++) {
              const pair = POSE_CONNECTIONS[i];
              const p1 = lm[pair[0]];
              const p2 = lm[pair[1]];
              ctx.beginPath();
              ctx.moveTo(p1.x * canvas.width, p1.y * canvas.height);
              ctx.lineTo(p2.x * canvas.width, p2.y * canvas.height);
              ctx.stroke();
            }

            // Draw vertical ideal plumb line from anchorX
            if (st.pathCount > 2) {
              const ax = st.anchorX * canvas.width;
              ctx.save();
              ctx.setLineDash([4, 6]);
              ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.moveTo(ax, 24);
              ctx.lineTo(ax, canvas.height - 24);
              ctx.stroke();
              ctx.restore();
            }

            // Draw Bar Path Ribbon (lime = straight vertical, orange = horizontal drift)
            if (st.pathCount >= 2) {
              ctx.lineWidth = 4;
              ctx.lineCap = 'round';
              let prev = st.path[st.pathHead];
              for (let i = 1; i < st.pathCount; i++) {
                const cur = st.path[(st.pathHead + i) % VBT_PATH_CAP];
                const alpha = 0.2 + (i / st.pathCount) * 0.8;
                ctx.strokeStyle = cur.driftOk
                  ? `rgba(200, 245, 80, ${alpha.toFixed(2)})`
                  : `rgba(255, 90, 31, ${alpha.toFixed(2)})`;
                ctx.beginPath();
                ctx.moveTo(prev.x, prev.y);
                ctx.lineTo(cur.x, cur.y);
                ctx.stroke();
                prev = cur;
              }

              // Live bar tracker puck
              ctx.fillStyle = prev.driftOk ? '#c8f550' : '#ff5a1f';
              ctx.beginPath();
              ctx.arc(prev.x, prev.y, 6, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#0b0d11';
              ctx.lineWidth = 2;
              ctx.stroke();
            }

            const prevM = lastMetricsRef.current;
            if (
              prevM.kneeAngleDeg !== kneeAngleDeg ||
              prevM.shoulderTiltDeg !== shoulderTiltDeg ||
              prevM.valgusAlert !== valgusAlert ||
              prevM.depthStatus !== depthStatus ||
              prevM.repsCount !== st.repsCount ||
              prevM.lastRepVelocity !== st.lastRepVelocity ||
              prevM.bestRepVelocity !== st.bestRepVelocity ||
              prevM.velocityLossPct !== velocityLossPct ||
              prevM.barDriftCm !== driftCm ||
              prevM.fatigueWarning !== fatigueWarning
            ) {
              const nextMetrics: VbtMetrics = {
                kneeAngleDeg,
                shoulderTiltDeg,
                valgusAlert,
                depthStatus,
                repsCount: st.repsCount,
                lastRepVelocity: st.lastRepVelocity,
                bestRepVelocity: st.bestRepVelocity,
                velocityLossPct,
                barDriftCm: driftCm,
                fatigueWarning,
              };
              lastMetricsRef.current = nextMetrics;
              setMetrics(nextMetrics);
            }
          }
        }
      }
      if (active && isStarted && !isBgPaused && !document.hidden && !rafId) {
        rafId = requestAnimationFrame(loop);
      }
    };

    const startLoop = () => {
      if (active && isStarted && !isBgPaused && !document.hidden && !rafId) {
        rafId = requestAnimationFrame(loop);
      }
    };

    const unsubscribeLifecycle = subscribeAppLifecycle((state) => {
      isBgPaused = state === 'background' || state === 'hidden';
      if (isBgPaused) stopLoop();
      else startLoop();
    });

    const start = async () => {
      try {
        setStatus('Запуск камеры и трекера штанги...');
        const localStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode, width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        if (!active || !videoRef.current) {
          localStream.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = localStream;
        videoRef.current.srcObject = localStream;
        await videoRef.current.play();
        if (!active) {
          releaseResources();
          return;
        }

        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
        );
        if (!active) {
          releaseResources();
          return;
        }

        const localLandmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
        });

        if (!active) {
          localLandmarker.close();
          releaseResources();
          return;
        }
        landmarker = localLandmarker;
        isStarted = true;
        setStatus('Трекер активен · Траектория и скорость');
        startLoop();
      } catch {
        releaseResources();
        if (active) {
          setStatus('Нет доступа к камере. Разреши камеру в Safari / Chrome.');
        }
      }
    };

    start();

    return () => {
      active = false;
      isStarted = false;
      unsubscribeLifecycle();
      stopLoop();
      releaseResources();
    };
  }, [isOpen, facingMode]);

  const edgeSwipe = useEdgeSwipeBack({ enabled: isOpen, onBack: onClose, hapticsEnabled });

  if (!isOpen) return null;

  return (
    <div
      {...edgeSwipe.handlers}
      style={edgeSwipe.style}
      className="fixed inset-0 z-[95] bg-[#060709] flex flex-col justify-between p-3 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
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
      {/* Top VBT Bar */}
      <div className="flex items-center justify-between gap-2 max-w-2xl w-full mx-auto">
        <div className="min-w-0">
          <div className="text-[11px] font-mono uppercase tracking-[0.14em] ic-signal-text font-bold">
            ТРЕКЕР ШТАНГИ
          </div>
          <div className="text-[11px] text-white/60 truncate">{savedNotice || status}</div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setTrackPoint((p) => (p === 'wrists' ? 'shoulders' : 'wrists'));
              resetVbtSet();
            }}
            className="px-2.5 py-1.5 rounded-xl bg-white/10 text-[11px] font-medium text-white active:scale-95"
          >
            {trackPoint === 'wrists' ? 'Гриф: кисти' : 'Гриф: плечи'}
          </button>
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'));
            }}
            className="px-2.5 py-1.5 rounded-xl bg-white/10 text-[11px] font-medium text-white active:scale-95"
          >
            Камера
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-xl bg-rose-500/20 border border-rose-500/35 text-xs font-semibold text-rose-200 active:scale-95"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Live Video + Bar Path Canvas */}
      <div className="relative flex-1 max-w-2xl w-full mx-auto my-2.5 rounded-2xl overflow-hidden border border-white/10 bg-black">
        <video
          ref={videoRef}
          playsInline
          muted
          className="w-full h-full object-cover"
        />
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        />

        {/* Velocity Loss Stop Cue */}
        {metrics.fatigueWarning && (
          <div className="absolute top-3 left-3 right-3 px-3.5 py-2 rounded-xl bg-[#ff5a1f]/90 text-white text-xs font-semibold text-center shadow-lg">
            Потеря скорости {metrics.velocityLossPct}% — оптимально завершить подход
          </div>
        )}

        {/* Quick Actions inside viewport */}
        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={resetVbtSet}
            className="px-3 py-1.5 rounded-xl bg-black/65 backdrop-blur-md border border-white/15 text-[11px] font-mono font-semibold text-white active:scale-95"
          >
            Сброс подхода
          </button>
          <button
            type="button"
            onClick={handleSaveSnapshot}
            className="px-3 py-1.5 rounded-xl bg-[var(--ic-accent)] text-[var(--ic-accent-fg)] text-[11px] font-semibold active:scale-95"
          >
            Сохранить кадр
          </button>
        </div>
      </div>

      {/* Bottom VBT Instrument Cluster */}
      <div className="max-w-2xl w-full mx-auto grid grid-cols-4 gap-1.5">
        <div className="p-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-center">
          <div className="text-[9px] uppercase tracking-wider text-white/50">Повторы</div>
          <div className="font-mono tabular text-lg font-bold text-white mt-0.5">
            {metrics.repsCount}
          </div>
        </div>
        <div className="p-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-center">
          <div className="text-[9px] uppercase tracking-wider text-white/50">Скорость</div>
          <div className="font-mono tabular text-lg font-bold ic-signal-text mt-0.5">
            {metrics.lastRepVelocity > 0 ? metrics.lastRepVelocity.toFixed(2) : '—'}
            <span className="text-[10px] font-normal text-white/50 ml-0.5">м/с</span>
          </div>
        </div>
        <div className="p-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-center">
          <div className="text-[9px] uppercase tracking-wider text-white/50">Потеря V</div>
          <div
            className={`font-mono tabular text-lg font-bold mt-0.5 ${
              metrics.velocityLossPct >= 20 ? 'text-[#ff5a1f]' : 'text-white'
            }`}
          >
            {metrics.velocityLossPct}%
          </div>
        </div>
        <div className="p-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-center">
          <div className="text-[9px] uppercase tracking-wider text-white/50">Снос оси</div>
          <div
            className={`font-mono tabular text-lg font-bold mt-0.5 ${
              metrics.barDriftCm > 7 ? 'text-[#ff5a1f]' : 'text-emerald-400'
            }`}
          >
            {metrics.barDriftCm}
            <span className="text-[10px] font-normal text-white/50 ml-0.5">см</span>
          </div>
        </div>
      </div>
    </div>
  );
};
