import { getOnboardingAssetPaths, type OnboardingGender } from './onboardingTour';

const THUMB_WIDTH = 160;
const THUMB_HEIGHT = 214;

const thumbCache = new Map<OnboardingGender, Promise<string | null>>();

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

async function buildCutoutDataUrl(gender: OnboardingGender): Promise<string | null> {
  if (typeof document === 'undefined') return null;
  const { colorUrl, depthUrl } = getOnboardingAssetPaths(gender);
  try {
    const [colorImg, depthImg] = await Promise.all([loadImage(colorUrl), loadImage(depthUrl)]);
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = THUMB_WIDTH;
    colorCanvas.height = THUMB_HEIGHT;
    const cCtx = colorCanvas.getContext('2d', { willReadFrequently: true });
    if (!cCtx) return null;

    const depthCanvas = document.createElement('canvas');
    depthCanvas.width = THUMB_WIDTH;
    depthCanvas.height = THUMB_HEIGHT;
    const dCtx = depthCanvas.getContext('2d', { willReadFrequently: true });
    if (!dCtx) return null;

    cCtx.drawImage(colorImg, 0, 0, THUMB_WIDTH, THUMB_HEIGHT);
    dCtx.drawImage(depthImg, 0, 0, THUMB_WIDTH, THUMB_HEIGHT);

    const cImgData = cCtx.getImageData(0, 0, THUMB_WIDTH, THUMB_HEIGHT);
    const dImgData = dCtx.getImageData(0, 0, THUMB_WIDTH, THUMB_HEIGHT);
    const cPixels = cImgData.data;
    const dPixels = dImgData.data;

    // Cut background cleanly using depth map: alpha = clamp((depth - 16) / 18, 0, 1)
    for (let i = 0; i < cPixels.length; i += 4) {
      const depth = dPixels[i];
      const rawAlpha = (depth - 16) / 18;
      const alpha = rawAlpha <= 0 ? 0 : rawAlpha >= 1 ? 1 : rawAlpha;
      cPixels[i + 3] = Math.round(alpha * 255);
    }

    cCtx.putImageData(cImgData, 0, 0);
    return colorCanvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

/**
 * Generates and caches a crisp 160x214 transparent cutout thumbnail from the
 * existing 2.5D portrait + depth map pair (pure 2D canvas, 0 WebGL).
 */
export function getTransparentBustThumbUrl(gender: OnboardingGender): Promise<string | null> {
  const cached = thumbCache.get(gender);
  if (cached) return cached;
  const pending = buildCutoutDataUrl(gender).then((url) => {
    if (!url) {
      thumbCache.delete(gender);
    }
    return url;
  });
  thumbCache.set(gender, pending);
  return pending;
}
