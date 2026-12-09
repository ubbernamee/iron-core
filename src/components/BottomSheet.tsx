import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NativeiOSBridge } from '../engine/iosBridge';
import { CloseIcon } from './Icons';

let openBottomSheetCount = 0;

interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onDragProgress?: (ratio: number) => void;
  title: string;
  subtitle?: string;
  hapticsEnabled: boolean;
  children: React.ReactNode;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  isOpen,
  onClose,
  onDragProgress,
  title,
  subtitle,
  hapticsEnabled,
  children,
}) => {
  const [entered, setEntered] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const startYRef = useRef<number | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDragY(0);
      setIsDragging(false);
      onDragProgress?.(0);
      openBottomSheetCount += 1;
      document.body.style.overflow = 'hidden';
      const raf = requestAnimationFrame(() => setEntered(true));
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', onKeyDown);
      return () => {
        cancelAnimationFrame(raf);
        window.removeEventListener('keydown', onKeyDown);
        openBottomSheetCount = Math.max(0, openBottomSheetCount - 1);
        if (openBottomSheetCount === 0) {
          document.body.style.overflow = '';
        }
      };
    } else {
      setEntered(false);
      setDragY(0);
      setIsDragging(false);
      if (openBottomSheetCount === 0) {
        document.body.style.overflow = '';
      }
      onDragProgress?.(1);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const beginDrag = (clientY: number) => {
    startYRef.current = clientY;
    setIsDragging(true);
  };

  const moveDrag = (clientY: number) => {
    if (startYRef.current === null) return;
    const rawDelta = clientY - startYRef.current;
    // Rubber-band resistance when pulling upward; 1:1 tracking when dragging down
    const delta = rawDelta < 0 ? -Math.min(28, Math.pow(-rawDelta, 0.72) * 0.5) : rawDelta;
    setDragY(delta);
    onDragProgress?.(Math.min(1, Math.max(0, delta) / 260));
  };

  const endDrag = () => {
    if (startYRef.current === null) return;
    setIsDragging(false);
    if (dragY > 95) {
      NativeiOSBridge.haptic('light', hapticsEnabled);
      onClose();
    } else {
      setDragY(0);
      onDragProgress?.(0);
    }
    startYRef.current = null;
  };

  const clampedDown = Math.max(0, dragY);
  const backdropOpacity = entered ? Math.max(0, 0.78 * (1 - clampedDown / 340)) : 0;
  const contentOpacity = entered ? Math.max(0.55, 1 - clampedDown / 520) : 0;
  const sheetTransform = !entered ? 'translate3d(0, 100%, 0)' : `translate3d(0, ${dragY}px, 0)`;

  const sheetNode = (
    <div
      onClick={() => {
        NativeiOSBridge.haptic('light', hapticsEnabled);
        onClose();
      }}
      style={{
        backgroundColor: `rgba(2, 4, 9, ${backdropOpacity})`,
        transition: isDragging ? 'none' : 'background-color 0.32s var(--spring-ios)',
      }}
      className="fixed inset-0 backdrop-blur-md z-[80] flex items-end sm:items-center justify-center touch-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: sheetTransform,
          transition: isDragging ? 'none' : 'transform 0.36s var(--spring-ios)',
          background: 'var(--ic-sheet-bg)',
          borderTop: '1px solid var(--ic-sheet-border)',
          boxShadow: 'var(--ic-sheet-shadow)',
        }}
        className="w-full max-w-lg rounded-t-[24px] sm:rounded-[20px] max-h-[88dvh] flex flex-col will-change-transform"
      >
        {/* Drag Handle & Header */}
        <div
          onTouchStart={(e) => beginDrag(e.touches[0].clientY)}
          onTouchMove={(e) => moveDrag(e.touches[0].clientY)}
          onTouchEnd={endDrag}
          onTouchCancel={endDrag}
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse') beginDrag(e.clientY);
          }}
          onPointerMove={(e) => {
            if (e.pointerType === 'mouse' && isDragging) moveDrag(e.clientY);
          }}
          onPointerUp={(e) => {
            if (e.pointerType === 'mouse') endDrag();
          }}
          className="pt-2.5 pb-3.5 px-5 cursor-grab active:cursor-grabbing select-none shrink-0 touch-none border-b border-[var(--ic-card-border)]"
        >
          <div className="w-9 h-1 rounded-full bg-current opacity-20 mx-auto mb-3" />
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              {subtitle && (
                <div className="text-[11px] font-medium luma-muted truncate">
                  {subtitle}
                </div>
              )}
              <h3 className="text-[17px] font-semibold tracking-[-0.02em] luma-title leading-snug truncate">
                {title}
              </h3>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                NativeiOSBridge.haptic('light', hapticsEnabled);
                onClose();
              }}
              aria-label="Закрыть"
              className="w-8 h-8 rounded-full luma-surface-pill flex items-center justify-center shrink-0 active:scale-90 transition-transform"
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div
          style={{ WebkitOverflowScrolling: 'touch', opacity: contentOpacity, transition: isDragging ? 'none' : 'opacity 0.28s ease' }}
          className="ios-scroll-container touch-pan-y px-5 pt-3 pb-[max(1.75rem,calc(1.25rem+env(safe-area-inset-bottom)))] flex-1"
        >
          {children}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(sheetNode, document.body) : sheetNode;
};
