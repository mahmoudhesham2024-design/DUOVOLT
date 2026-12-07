import { useCallback, useEffect, useRef, useState } from 'react';

export type BrowserNotificationPermissionState =
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported';

export interface RestTimerState {
  durationSeconds: number;
  remainingSeconds: number;
  isRunning: boolean;
  soundEnabled: boolean;
  notificationsEnabled: boolean;
  permissionState: BrowserNotificationPermissionState;
  start: (customDuration?: number) => void;
  pause: () => void;
  resume: () => void;
  reset: (newDuration?: number) => void;
  adjustSeconds: (delta: number) => void;
  setDurationSeconds: (seconds: number) => void;
  setSoundEnabled: (enabled: boolean) => void;
  requestNotificationPermission: () => Promise<BrowserNotificationPermissionState>;
}

function getPermissionState(): BrowserNotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

function playCompletionBeep(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    // Close AudioContext after chime ends to prevent resource leaks (AUD-019)
    osc.onended = () => {
      void ctx.close();
    };
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // Browser autoplay policy may block audio before user gesture
  }
}

export function useRestTimer(
  initialSeconds = 90,
  notificationTitle = 'DUOVOLT',
  notificationBody = 'Rest timer complete!'
): RestTimerState {
  const [durationSeconds, setDurationState] = useState(initialSeconds);
  const [remainingSeconds, setRemainingSeconds] = useState(initialSeconds);
  const [isRunning, setIsRunning] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [permissionState, setPermissionState] = useState<BrowserNotificationPermissionState>(
    getPermissionState
  );

  // Wall-clock deadline prevents drift when mobile screen locks (AUD-019)
  const targetEndTimeMsRef = useRef<number | null>(null);
  const onCompleteRef = useRef<() => void>(() => {});
  onCompleteRef.current = () => {
    if (soundEnabled) {
      playCompletionBeep();
    }
    if (notificationsEnabled && getPermissionState() === 'granted') {
      try {
        new Notification(notificationTitle, { body: notificationBody });
      } catch {
        // Ignore platform notification restriction
      }
    }
  };

  const syncFromWallClock = useCallback(() => {
    const target = targetEndTimeMsRef.current;
    if (target === null) return;
    const nextRemaining = Math.max(0, Math.ceil((target - Date.now()) / 1000));
    setRemainingSeconds(nextRemaining);
    if (nextRemaining <= 0) {
      targetEndTimeMsRef.current = null;
      setIsRunning(false);
      onCompleteRef.current();
    }
  }, []);

  useEffect(() => {
    if (!isRunning) return;
    const interval = window.setInterval(syncFromWallClock, 500);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncFromWallClock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isRunning, syncFromWallClock]);

  const start = useCallback(
    (customDuration?: number) => {
      const target = Math.max(5, customDuration ?? durationSeconds);
      if (customDuration !== undefined) {
        setDurationState(target);
      }
      setRemainingSeconds(target);
      targetEndTimeMsRef.current = Date.now() + target * 1000;
      setIsRunning(true);
    },
    [durationSeconds]
  );

  const pause = useCallback(() => {
    if (targetEndTimeMsRef.current !== null) {
      const left = Math.max(0, Math.ceil((targetEndTimeMsRef.current - Date.now()) / 1000));
      setRemainingSeconds(left);
    }
    targetEndTimeMsRef.current = null;
    setIsRunning(false);
  }, []);

  const resume = useCallback(() => {
    if (remainingSeconds > 0) {
      targetEndTimeMsRef.current = Date.now() + remainingSeconds * 1000;
      setIsRunning(true);
    }
  }, [remainingSeconds]);

  const reset = useCallback(
    (newDuration?: number) => {
      const target = Math.max(5, newDuration ?? durationSeconds);
      targetEndTimeMsRef.current = null;
      setIsRunning(false);
      if (newDuration !== undefined) setDurationState(target);
      setRemainingSeconds(target);
    },
    [durationSeconds]
  );

  const adjustSeconds = useCallback((delta: number) => {
    setRemainingSeconds((prev) => {
      const next = Math.max(0, prev + delta);
      if (targetEndTimeMsRef.current !== null) {
        targetEndTimeMsRef.current = Date.now() + next * 1000;
      }
      return next;
    });
    setDurationState((prev) => Math.max(5, prev + delta));
  }, []);

  const setDurationSeconds = useCallback((seconds: number) => {
    const safe = Math.max(5, Math.min(600, seconds));
    targetEndTimeMsRef.current = null;
    setDurationState(safe);
    setRemainingSeconds(safe);
    setIsRunning(false);
  }, []);

  const requestNotificationPermission = useCallback(async () => {
    const current = getPermissionState();
    if (current === 'unsupported') {
      setPermissionState('unsupported');
      setNotificationsEnabled(false);
      return 'unsupported';
    }
    if (current === 'granted') {
      setPermissionState('granted');
      setNotificationsEnabled((prev) => !prev);
      return 'granted';
    }
    if (current === 'denied') {
      setPermissionState('denied');
      setNotificationsEnabled(false);
      return 'denied';
    }
    const result = await Notification.requestPermission();
    setPermissionState(result);
    setNotificationsEnabled(result === 'granted');
    return result;
  }, []);

  return {
    durationSeconds,
    remainingSeconds,
    isRunning,
    soundEnabled,
    notificationsEnabled,
    permissionState,
    start,
    pause,
    resume,
    reset,
    adjustSeconds,
    setDurationSeconds,
    setSoundEnabled,
    requestNotificationPermission,
  };
}
