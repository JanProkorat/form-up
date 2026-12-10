import { useEffect, useRef, useState } from 'react';

const TICK_MS = 250;

/**
 * Whole seconds counted while `running`; pausing keeps the count and resuming carries on from it.
 * `initialSeconds` is where the count starts on mount (a resumed workout); later changes are ignored.
 */
export function useClock(running: boolean, initialSeconds = 0): number {
  const [elapsedMs, setElapsedMs] = useState(initialSeconds * 1000);
  const elapsedRef = useRef(initialSeconds * 1000);

  useEffect(() => {
    if (!running) return;
    const origin = Date.now() - elapsedRef.current;
    const timer = setInterval(() => {
      elapsedRef.current = Date.now() - origin;
      setElapsedMs(elapsedRef.current);
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [running]);

  return Math.floor(elapsedMs / 1000);
}
