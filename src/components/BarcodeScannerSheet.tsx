import React, { useEffect, useRef, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';
import { clampFiniteNumber, sanitizePlainText } from '../utils/security';
import { BottomSheet } from './BottomSheet';
import { sanitizeNumericDraft } from '../utils/numericInput';

export interface ScannedFoodResult {
  name: string;
  kcal: number;
  p: number;
  f: number;
  c: number;
  grams: number;
}

interface BarcodeScannerSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onAddFood: (food: ScannedFoodResult) => void;
  hapticsEnabled: boolean;
}

interface ProductPer100g {
  name: string;
  brand: string;
  kcal: number;
  p: number;
  f: number;
  c: number;
}

export const BarcodeScannerSheet: React.FC<BarcodeScannerSheetProps> = ({
  isOpen,
  onClose,
  onAddFood,
  hapticsEnabled,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [barcodeInput, setBarcodeInput] = useState<string>('');
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [scannerSupported, setScannerSupported] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [product, setProduct] = useState<ProductPer100g | null>(null);
  const [grams, setGrams] = useState<number>(100);

  const lookupBarcode = async (rawCode: string) => {
    const clean = rawCode.replace(/\D/g, '').slice(0, 18);
    if (clean.length < 8) {
      setErrorMsg('Штрихкод должен содержать минимум 8 цифр (EAN-8 / EAN-13).');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setProduct(null);
    try {
      const controller = new AbortController();
      const tid = window.setTimeout(() => controller.abort(), 9000);
      const res = await fetch(
        `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(clean)}.json`,
        { signal: controller.signal }
      );
      window.clearTimeout(tid);
      if (!res.ok) throw new Error('Продукт не найден в базе OpenFoodFacts');
      const data = await res.json();
      if (data?.status !== 1 || !data?.product) {
        throw new Error('Продукт с таким штрихкодом не найден');
      }
      const p = data.product;
      const nut = p.nutriments || {};
      const name = sanitizePlainText(p.product_name_ru || p.product_name || 'Продукт по штрихкоду', 72);
      const brand = sanitizePlainText(p.brands || '', 40);
      const kcal = clampFiniteNumber(nut['energy-kcal_100g'] ?? nut['energy-kcal'], 0, 1200, 0);
      const prot = clampFiniteNumber(nut.proteins_100g ?? nut.proteins, 0, 100, 0, true);
      const fat = clampFiniteNumber(nut.fat_100g ?? nut.fat, 0, 100, 0, true);
      const carbs = clampFiniteNumber(nut.carbohydrates_100g ?? nut.carbohydrates, 0, 100, 0, true);

      setProduct({
        name: name || 'Продукт',
        brand,
        kcal: Math.round(kcal),
        p: Number(prot.toFixed(1)),
        f: Number(fat.toFixed(1)),
        c: Number(carbs.toFixed(1)),
      });
      setGrams(100);
      NativeiOSBridge.haptic('success', hapticsEnabled);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Не удалось загрузить данные о продукте');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      setCameraActive(false);
      return;
    }
    const hasNativeDetector = typeof window !== 'undefined' && 'BarcodeDetector' in window;
    setScannerSupported(hasNativeDetector);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !cameraActive) return;
    let active = true;
    let stream: MediaStream | null = null;
    let timerId = 0;

    const startCam = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        if (!active || !videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();

        const DetectorCtor = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (el: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>> } }).BarcodeDetector;
        if (!DetectorCtor) return;
        const detector = new DetectorCtor({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });

        const poll = async () => {
          if (!active || !videoRef.current) return;
          try {
            if (videoRef.current.readyState >= 2) {
              const found = await detector.detect(videoRef.current);
              const val = found?.[0]?.rawValue;
              if (val) {
                setBarcodeInput(val);
                setCameraActive(false);
                lookupBarcode(val);
                return;
              }
            }
          } catch {
            // ignore frame detection error
          }
          timerId = window.setTimeout(poll, 320);
        };
        poll();
      } catch {
        setErrorMsg('Нет доступа к камере — введи штрихкод вручную.');
        setCameraActive(false);
      }
    };

    startCam();
    return () => {
      active = false;
      window.clearTimeout(timerId);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [isOpen, cameraActive]);

  const factor = grams / 100;
  const scaledKcal = product ? Math.round(product.kcal * factor) : 0;
  const scaledP = product ? Math.round(product.p * factor) : 0;
  const scaledF = product ? Math.round(product.f * factor) : 0;
  const scaledC = product ? Math.round(product.c * factor) : 0;

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Сканер штрихкодов"
      subtitle="База OpenFoodFacts · Без ограничений"
      hapticsEnabled={hapticsEnabled}
    >
      <div className="space-y-3.5 mt-2">
        {/* Manual / Scanned Input Row */}
        <div className="flex items-center gap-2">
          <input
            type="text"
            inputMode="numeric"
            value={barcodeInput}
            onChange={(e) => setBarcodeInput(sanitizeNumericDraft(e.target.value, false))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') lookupBarcode(barcodeInput);
            }}
            placeholder="Введи цифры штрихкода (EAN-13)..."
            className="flex-1 slate-well rounded-xl px-3 py-2.5 text-base font-mono tabular-nums luma-title focus:outline-none"
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => lookupBarcode(barcodeInput)}
            className="luma-primary-btn px-4 py-2.5 rounded-xl text-xs font-semibold active:scale-95 disabled:opacity-50"
          >
            {loading ? '...' : 'Найти'}
          </button>
        </div>

        {/* Camera Scanner Toggle */}
        {scannerSupported ? (
          <button
            type="button"
            onClick={() => setCameraActive((v) => !v)}
            className="w-full py-2.5 rounded-xl luma-surface-tile text-xs font-semibold luma-title active:scale-95"
          >
            {cameraActive ? 'Остановить камеру' : 'Сканировать камерой'}
          </button>
        ) : (
          <div className="text-[11px] luma-muted">
            В iOS Safari введи цифры под штрихкодом упаковки — продукт и КБЖУ загрузятся за секунду.
          </div>
        )}

        {cameraActive && (
          <div className="relative h-44 rounded-2xl overflow-hidden bg-black border border-white/10">
            <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
            <div className="pointer-events-none absolute inset-x-8 top-1/2 h-[2px] bg-[var(--ic-accent)] opacity-85" />
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
            {errorMsg}
          </div>
        )}

        {/* Found Product Card */}
        {product && (
          <div className="slate-card rounded-2xl p-4 space-y-3">
            <div>
              <div className="text-sm font-semibold luma-title">{product.name}</div>
              {product.brand && <div className="text-[11px] luma-muted">{product.brand}</div>}
            </div>

            <div className="ic-hud-grid grid-cols-4 text-center">
              <div className="ic-hud-cell">
                <div className="ic-hud-label">Ккал</div>
                <div className="ic-hud-value text-base font-bold mt-0.5">{scaledKcal}</div>
              </div>
              <div className="ic-hud-cell">
                <div className="ic-hud-label">Белок</div>
                <div className="ic-hud-value text-base font-bold ic-signal-text mt-0.5">{scaledP}г</div>
              </div>
              <div className="ic-hud-cell">
                <div className="ic-hud-label">Жиры</div>
                <div className="ic-hud-value text-base font-bold mt-0.5">{scaledF}г</div>
              </div>
              <div className="ic-hud-cell">
                <div className="ic-hud-label">Угл.</div>
                <div className="ic-hud-value text-base font-bold mt-0.5">{scaledC}г</div>
              </div>
            </div>

            {/* Portion Selector */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="luma-muted">Порция</span>
                <span className="font-mono font-semibold luma-title">{grams} г</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[50, 100, 150, 200].map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGrams(g)}
                    className={`py-1.5 rounded-lg font-mono text-xs font-semibold ${
                      grams === g ? 'luma-primary-btn' : 'luma-surface-tile luma-muted'
                    }`}
                  >
                    {g} г
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onAddFood({
                  name: `${product.name} (${grams} г)`,
                  kcal: scaledKcal,
                  p: scaledP,
                  f: scaledF,
                  c: scaledC,
                  grams,
                });
                setProduct(null);
                setBarcodeInput('');
                onClose();
              }}
              className="w-full py-3 rounded-xl luma-primary-btn text-xs font-semibold active:scale-95 transition-transform"
            >
              Добавить в рацион (+{scaledKcal} ккал)
            </button>
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
