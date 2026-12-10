import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NativeiOSBridge } from '../engine/iosBridge';
import { CheckIcon, ChevronDownIcon } from './Icons';

export interface IOSPopoverOption<T extends string = string> {
  value: T;
  label: string;
  subtitle?: string;
}

interface IOSPopoverSelectProps<T extends string = string> {
  value: T;
  options: IOSPopoverOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  className?: string;
  menuMinWidth?: number;
  hapticsEnabled?: boolean;
  soundEnabled?: boolean;
  ariaLabel?: string;
}

interface MenuCoords {
  top: number;
  left: number;
  width: number;
  openUpward: boolean;
}

export function IOSPopoverSelect<T extends string = string>({
  value,
  options,
  onChange,
  placeholder = 'Выбрать',
  className = '',
  menuMinWidth = 180,
  hapticsEnabled = true,
  soundEnabled = true,
  ariaLabel,
}: IOSPopoverSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const selectedOption = options.find((o) => o.value === value);

  const computeCoords = () => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.visualViewport?.height || window.innerHeight;
    if (rect.bottom < 0 || rect.top > vh) {
      setIsOpen(false);
      return;
    }
    const rowHeight = options.some((o) => Boolean(o.subtitle)) ? 56 : 42;
    const estHeight = Math.min(280, options.length * rowHeight + 12);
    const spaceBelow = vh - rect.bottom - 14;
    const spaceAbove = rect.top - 14;
    const openUpward = spaceBelow < estHeight && spaceAbove > spaceBelow;

    const width = Math.min(vw - 24, Math.max(rect.width, menuMinWidth));
    let left = rect.left;
    if (left + width > vw - 12) {
      left = Math.max(12, vw - width - 12);
    }
    const top = openUpward ? Math.max(12, rect.top - estHeight - 6) : Math.min(vh - estHeight - 12, rect.bottom + 6);
    setCoords({ top, left, width, openUpward });
  };

  useLayoutEffect(() => {
    if (!isOpen) return;
    computeCoords();
  }, [isOpen, options.length]);

  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };
    const onResize = () => computeCoords();
    const onScroll = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) return;
      computeCoords();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [isOpen, options.length, menuMinWidth]);

  const handleToggle = () => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    NativeiOSBridge.playTick(soundEnabled);
    setIsOpen((prev) => !prev);
  };

  const handleSelect = (nextVal: T) => {
    NativeiOSBridge.haptic('light', hapticsEnabled);
    NativeiOSBridge.playTick(soundEnabled);
    onChange(nextVal);
    setIsOpen(false);
  };

  const menuNode =
    isOpen && coords ? (
      <div
        ref={menuRef}
        role="listbox"
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'fixed',
          top: `${coords.top}px`,
          left: `${coords.left}px`,
          width: `${coords.width}px`,
          transformOrigin: coords.openUpward ? 'bottom left' : 'top left',
        }}
        className="ic-popover-menu z-[130] rounded-[16px] overflow-hidden py-1 max-h-[280px] overflow-y-auto ios-scroll-container"
      >
        {options.map((opt, idx) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={active}
              onClick={() => handleSelect(opt.value)}
              className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2.5 transition-colors active:opacity-70 ${
                idx > 0 ? 'border-t border-[var(--ic-card-border)]' : ''
              } ${active ? 'ic-popover-item-active' : 'hover:bg-[var(--ic-card-border)]'}`}
            >
              <div className="min-w-0">
                <div
                  className={`text-xs truncate ${
                    active ? 'font-semibold luma-title' : 'font-medium luma-title opacity-90'
                  }`}
                >
                  {opt.label}
                </div>
                {opt.subtitle && (
                  <div className="text-[10px] luma-muted truncate mt-0.5">{opt.subtitle}</div>
                )}
              </div>
              <span
                className={`w-4 h-4 flex items-center justify-center shrink-0 transition-opacity ${
                  active ? 'opacity-100 ic-signal-text' : 'opacity-0'
                }`}
              >
                <CheckIcon className="w-3.5 h-3.5" />
              </span>
            </button>
          );
        })}
      </div>
    ) : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        onClick={handleToggle}
        className={`flex items-center justify-between gap-2 text-left transition-all active:scale-[0.99] focus:outline-none ${className}`}
      >
        <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
        <ChevronDownIcon
          className={`w-3.5 h-3.5 shrink-0 luma-muted transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>
      {menuNode && (typeof document !== 'undefined' ? createPortal(menuNode, document.body) : menuNode)}
    </>
  );
}
