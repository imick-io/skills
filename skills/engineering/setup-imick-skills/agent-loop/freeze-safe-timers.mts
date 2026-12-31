// The loop talks to git, gh and docker synchronously, so a pass can freeze this
// process for minutes. The sandbox library's start-up limits (10 s to 2 min)
// keep counting through a freeze, and fire before the finished work's own
// events are read: a sandbox that was fine "times out". Here a timer in that
// range that fires after a freeze starts over instead, once per freeze, so it
// only ends work that had its full time to run. Imported first by main.mts.
import { performance } from "node:perf_hooks";

const MIN_MS = 5_000;
const MAX_MS = 120_000;
const BEAT_MS = 500;
const FREEZE_MS = 1_000;

// The beat is always due before the timers it judges, so it runs first after a freeze.
let last = performance.now();
let freezes = 0;
setInterval(() => {
  const now = performance.now();
  if (now - last - BEAT_MS >= FREEZE_MS) freezes++;
  last = now;
}, BEAT_MS).unref();

const native = globalThis.setTimeout;
const patched = (callback: (...args: unknown[]) => void, ms?: number, ...args: unknown[]) => {
  if (typeof callback !== "function" || !ms || ms < MIN_MS || ms > MAX_MS) return native(callback, ms, ...args);
  let seen = freezes;
  const timer = native(() => {
    if (freezes !== seen) {
      seen = freezes;
      timer.refresh(); // same handle, so clearTimeout still works
      return;
    }
    callback(...args);
  }, ms);
  return timer;
};
globalThis.setTimeout = Object.assign(patched, native) as unknown as typeof setTimeout;
