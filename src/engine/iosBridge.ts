import { playRestTimerAlert } from './timerAlert';

export const NativeiOSBridge = {
  isNativeCapacitor(): boolean {
    const w = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
    return Boolean(w.Capacitor?.isNativePlatform?.());
  },
  getPlugin(): Record<string, (args?: unknown) => Promise<unknown>> | null {
    const w = window as unknown as {
      Capacitor?: { Plugins?: { IronCoreLiveActivity?: Record<string, (args?: unknown) => Promise<unknown>> } };
    };
    return w.Capacitor?.Plugins?.IronCoreLiveActivity || null;
  },
  haptic(style: 'light' | 'medium' | 'heavy' | 'success' = 'medium', enabled = true): void {
    if (!enabled) return;
    try {
      const plugin = this.getPlugin();
      if (plugin?.triggerHaptic) {
        void plugin.triggerHaptic({ style });
        return;
      }
      const lbl = document.getElementById('ios-haptic-label');
      if (lbl) lbl.click();
      const nav = navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } };
      if (nav.vibrate && (!nav.userActivation || nav.userActivation.hasBeenActive)) {
        nav.vibrate(style === 'heavy' ? 18 : style === 'light' ? 6 : 11);
      }
    } catch {}
  },
  async syncLiveActivity(payload: Record<string, unknown>): Promise<boolean> {
    try {
      const plugin = this.getPlugin();
      if (plugin?.startOrUpdateActivity) {
        await plugin.startOrUpdateActivity(payload);
        return true;
      }
    } catch {}
    return false;
  },
  async endLiveActivity(): Promise<void> {
    try {
      const plugin = this.getPlugin();
      if (plugin?.endActivity) await plugin.endActivity();
    } catch {}
  },
  triggerShortcutsDynamicIslandTimer(seconds: number, shortcutName = 'IronCoreTimer'): void {
    try {
      const encodedName = encodeURIComponent(shortcutName || 'IronCoreTimer');
      window.location.href = `shortcuts://run-shortcut?name=${encodedName}&input=text&text=${Math.round(seconds)}`;
    } catch {}
  },
  wakeLockSentinel: null as WakeLockSentinel | null,
  async setKeepAwake(enabled: boolean): Promise<boolean> {
    try {
      const plugin = this.getPlugin();
      if (plugin?.setKeepAwake) {
        await plugin.setKeepAwake({ enabled });
        return true;
      }
      if ('wakeLock' in navigator) {
        if (enabled) {
          if (!this.wakeLockSentinel) {
            this.wakeLockSentinel = await navigator.wakeLock.request('screen');
            this.wakeLockSentinel.addEventListener('release', () => {
              this.wakeLockSentinel = null;
            });
          }
          return true;
        } else if (this.wakeLockSentinel) {
          await this.wakeLockSentinel.release();
          this.wakeLockSentinel = null;
        }
      }
    } catch {}
    return false;
  },
  async shareText(title: string, text: string): Promise<boolean> {
    if (navigator.share) {
      try {
        await navigator.share({ title, text });
        return true;
      } catch {
        return false;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  },
  playChime(enabled = true): void {
    playRestTimerAlert(enabled, typeof document !== 'undefined' && document.documentElement.dataset.winter === '1');
  },
};
