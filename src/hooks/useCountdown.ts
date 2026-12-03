'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Counts from `from` down to 1, one step every `stepMs`, then calls onDone.
 * Mount the component that uses it fresh for each countdown (or key it).
 */
export function useCountdown(from: number, stepMs: number, onDone: () => void, onStep?: (n: number) => void): number {
  const [n, setN] = useState(from);
  const doneRef = useRef(onDone);
  const stepRef = useRef(onStep);
  useEffect(() => {
    doneRef.current = onDone;
    stepRef.current = onStep;
  });

  useEffect(() => {
    let current = from;
    stepRef.current?.(current);
    const id = window.setInterval(() => {
      current -= 1;
      if (current <= 0) {
        window.clearInterval(id);
        doneRef.current();
        return;
      }
      setN(current);
      stepRef.current?.(current);
    }, stepMs);
    return () => window.clearInterval(id);
  }, [from, stepMs]);

  return n;
}
