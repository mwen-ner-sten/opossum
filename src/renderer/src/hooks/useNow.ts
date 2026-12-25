import { useCallback, useSyncExternalStore } from 'react';

interface Clock {
  now: number;
  timer: number | undefined;
  listeners: Set<() => void>;
}

// One clock per interval length, shared by everything that asks for it. Every caller currently
// uses the default, so a board of any size runs a single timer.
const clocks = new Map<number, Clock>();

function clockFor(intervalMs: number): Clock {
  let clock = clocks.get(intervalMs);
  if (!clock) {
    clock = { now: Date.now(), timer: undefined, listeners: new Set() };
    clocks.set(intervalMs, clock);
  }
  return clock;
}

/** Current time, refreshed on an interval, for live relative timestamps ("12 s ago"). */
export function useNow(intervalMs = 1_000): number {
  const subscribe = useCallback(
    (listener: () => void) => {
      const clock = clockFor(intervalMs);
      clock.listeners.add(listener);
      clock.timer ??= window.setInterval(() => {
        clock.now = Date.now();
        clock.listeners.forEach((notify) => notify());
      }, intervalMs);
      return () => {
        clock.listeners.delete(listener);
        if (clock.listeners.size === 0) {
          window.clearInterval(clock.timer);
          clock.timer = undefined;
        }
      };
    },
    [intervalMs],
  );
  return useSyncExternalStore(subscribe, () => {
    const clock = clockFor(intervalMs);
    // A stopped clock goes stale. Catch it up, but only once it is a full interval out, so that
    // repeated reads during a render return the same value.
    if (clock.timer === undefined && Math.abs(Date.now() - clock.now) >= intervalMs) {
      clock.now = Date.now();
    }
    return clock.now;
  });
}
