import React from 'react';
import { buildCrashReportText, recordCrashLog } from '../utils/crashLogger';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  moduleName?: string;
  compact?: boolean;
  fallback?: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMsg: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const msg = error instanceof Error ? error.message : String(error || 'Неизвестная ошибка');
    return { hasError: true, errorMsg: msg };
  }

  componentDidCatch(error: unknown) {
    // Keep console diagnostic for debugging without crashing the whole PWA
    console.error(`[IRON CORE ErrorBoundary${this.props.moduleName ? `:${this.props.moduleName}` : ''}]`, error);
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMsg: '' });
  };

  handleHardReload = async () => {
    try {
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.allSettled(regs.map((r) => r.unregister()));
      }
      if (typeof window !== 'undefined' && 'caches' in window) {
        const keys = await window.caches.keys();
        await Promise.allSettled(keys.map((k) => window.caches.delete(k)));
      }
    } catch {
      // Ignore storage/SW errors and still reload cleanly
    }
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  private isPreloadError(): boolean {
    const msg = this.state.errorMsg.toLowerCase();
    return (
      msg.includes('unable to preload css') ||
      msg.includes('failed to fetch dynamically imported module') ||
      msg.includes('loading chunk') ||
      msg.includes('importing a module script failed')
    );
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    if (this.props.fallback !== undefined) {
      return this.props.fallback;
    }

    if (this.props.compact) {
      return (
        <div className="p-5 rounded-2xl bg-[#141519] border border-white/10 text-center space-y-2.5">
          <div className="text-xs font-bold luma-title">
            Модуль {this.props.moduleName || ''} временно недоступен
          </div>
          <p className="text-[11px] font-mono luma-muted break-words">{this.state.errorMsg}</p>
          <button
            onClick={this.handleReset}
            className="px-4 py-2 rounded-xl bg-[var(--ic-accent)] text-[var(--ic-accent-fg)] text-xs font-extrabold active:scale-95 transition-transform"
          >
            Перезагрузить модуль
          </button>
          <button
            type="button"
            onClick={() => {
              try {
                void navigator.clipboard?.writeText(buildCrashReportText()).catch(() => {});
              } catch {
                // ignore
              }
            }}
            className="ml-2 px-3 py-2 rounded-xl text-[11px] font-medium luma-surface-tile luma-muted active:scale-95"
          >
            Скопировать отчёт
          </button>
        </div>
      );
    }

    return (
      <div className="min-h-dvh bg-[#090a0c] text-[#f7f7f9] flex items-center justify-center p-6">
        <div className="max-w-sm w-full p-6 rounded-3xl bg-[#141519] border border-white/10 text-center space-y-4 shadow-2xl">
          <div className="font-mono text-[11px] uppercase tracking-widest ic-signal-text font-bold">
            IRON CORE · SAFE MODE
          </div>
          <div className="text-base font-bold">
            Произошёл сбой{this.props.moduleName ? ` (${this.props.moduleName})` : ''}
          </div>
          <p className="text-xs luma-muted leading-relaxed">
            {this.isPreloadError()
              ? 'Обнаружена новая версия приложения. Очисти кэш и обнови страницу — твои данные в IndexedDB в безопасности.'
              : 'Твои подходы и данные в безопасности в IndexedDB. Перезагрузи модуль или обнови страницу.'}
          </p>
          {this.state.errorMsg && (
            <div className="p-2.5 rounded-xl slate-well font-mono text-[10px] luma-muted break-words">
              {this.state.errorMsg}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              onClick={this.handleReset}
              className="py-2.5 rounded-xl bg-[var(--ic-accent)] text-[var(--ic-accent-fg)] text-xs font-extrabold active:scale-95 transition-transform"
            >
              Повторить
            </button>
            <button
              onClick={() => void this.handleHardReload()}
              className="py-2.5 rounded-xl ic-mono-btn luma-title text-xs font-semibold active:scale-95 transition-transform"
            >
              {this.isPreloadError() ? 'Обновить кэш' : 'Обновить'}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
