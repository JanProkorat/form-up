import { useEffect, useRef, useState } from 'react';

const TICK_MS = 250;

/** Whole seconds counted while `running`; pausing keeps the count and resuming carries on from it. */
export function useClock(running: boolean): number {
  const [elapsedMs, setElapsedMs] = useState(0);
  const elapsedRef = useRef(0);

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
