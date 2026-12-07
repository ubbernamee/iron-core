import React, { useEffect } from 'react';
import { useRestTimer } from '../hooks/useRestTimerStore';

/**
 * Isolated zero-DOM subscriber that drives ambient studio lighting
 * via html[data-live-state] without causing any re-renders in App.tsx.
 */
export const LiveAmbientStateSync: React.FC = React.memo(() => {
  const { timerRunning, timerSec } = useRestTimer();

  useEffect(() => {
    const state = !timerRunning ? 'idle' : timerSec <= 10 ? 'countdown' : 'rest';
    document.documentElement.setAttribute('data-live-state', state);
    return () => {
      document.documentElement.setAttribute('data-live-state', 'idle');
    };
  }, [timerRunning, timerSec <= 10]);

  return null;
});
