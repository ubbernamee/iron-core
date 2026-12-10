import React, { useRef, useState } from 'react';
import { NativeiOSBridge } from '../engine/iosBridge';

interface UseEdgeSwipeBackOptions {
  enabled: boolean;
  onBack: () => void;
  hapticsEnabled?: boolean;
  edgeZonePx?: number;
  thresholdPx?: number;
}

interface EdgeSwipeResult {
  dragX: number;
  isSwiping: boolean;
  handlers: {
    onTouchStart: (e: React.TouchEvent) => void;
    onTouchMove: (e: React.TouchEvent) => void;
    onTouchEnd: () => void;
    onTouchCancel: () => void;
  };
  style: React.CSSProperties;
}

/**
 * Native iOS left-edge interactive swipe-back gesture for full-screen modals.
 * Activates exclusively when touch starts within the left system edge zone (default 28px)
 * so inner sliders and vertical scrolling never conflict.
 */
export function useEdgeSwipeBack({
  enabled,
  onBack,
  hapticsEnabled = true,
  edgeZonePx = 28,
  thresholdPx = 88,
}: UseEdgeSwipeBackOptions): EdgeSwipeResult {
  const [dragX, setDragX] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);

  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const lockedHorizontalRef = useRef<boolean>(false);
  const dragXRef = useRef<number>(0);

  const reset = () => {
    startXRef.current = null;
    startYRef.current = null;
    lockedHorizontalRef.current = false;
    dragXRef.current = 0;
    setIsSwiping(false);
    setDragX(0);
  };

  const onTouchStart = (e: React.TouchEvent) => {
    if (!enabled || e.touches.length !== 1) return;
    const t = e.touches[0];
    if (t.clientX > edgeZonePx) return;
    startXRef.current = t.clientX;
    startYRef.current = t.clientY;
    startTimeRef.current = performance.now();
    lockedHorizontalRef.current = false;
    dragXRef.current = 0;
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (!enabled || startXRef.current === null || startYRef.current === null) return;
    const t = e.touches[0];
    const dx = t.clientX - startXRef.current;
    const dy = t.clientY - startYRef.current;

    if (!lockedHorizontalRef.current) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > dx) {
        // User is scrolling vertically; abort edge swipe
        reset();
        return;
      }
      if (dx > 8 && dx > Math.abs(dy) * 1.2) {
        lockedHorizontalRef.current = true;
        setIsSwiping(true);
      } else {
        return;
      }
    }

    const clamped = Math.max(0, dx);
    dragXRef.current = clamped;
    setDragX(clamped);
  };

  const onTouchEnd = () => {
    if (!lockedHorizontalRef.current) {
      reset();
      return;
    }
    const elapsed = Math.max(16, performance.now() - startTimeRef.current);
    const velocity = dragXRef.current / elapsed; // px per ms
    const shouldClose = dragXRef.current >= thresholdPx || (dragXRef.current > 44 && velocity > 0.45);

    reset();
    if (shouldClose) {
      NativeiOSBridge.haptic('light', hapticsEnabled);
      onBack();
    }
  };

  const progress = Math.min(1, dragX / 260);
  const style: React.CSSProperties =
    dragX > 0 || isSwiping
      ? {
          transform: `translate3d(${dragX}px, 0, 0)`,
          opacity: Math.max(0.55, 1 - progress * 0.42),
          transition: isSwiping ? 'none' : 'transform 0.28s var(--spring-ios), opacity 0.24s ease',
          willChange: 'transform',
        }
      : {
          transition: 'transform 0.28s var(--spring-ios), opacity 0.24s ease',
        };

  return {
    dragX,
    isSwiping,
    handlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel: reset,
    },
    style,
  };
}
