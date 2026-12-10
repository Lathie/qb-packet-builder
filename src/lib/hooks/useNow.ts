'use client';
import { useEffect, useState } from 'react';

/** Current time, re-rendering every `intervalMs` (so stale locks disappear on their own). */
export function useNow(intervalMs = 5000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}
