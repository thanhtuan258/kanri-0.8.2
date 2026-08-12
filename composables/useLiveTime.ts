/* SPDX-FileCopyrightText: Copyright (c) 2022-2025 trobonox <hello@trobo.dev>

SPDX-License-Identifier: GPL-3.0-or-later

Kanri is an offline Kanban board app made using Tauri and Nuxt.
Copyright (C) 2022-2025 trobonox <hello@trobo.dev>

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

/*
 * Shared reactive clock.
 *
 * Why this exists: `new Date()` / `Date.now()` is not a reactive dependency,
 * so a `computed()` that formats a relative due date is only re-evaluated when
 * the component happens to re-render. With the app left open overnight the
 * countdown stayed frozen at whatever it said when the card was mounted.
 *
 * This module exposes a single module-scoped ref that is updated when:
 *   1. every second, while the window is visible (fine-grained countdowns)
 *   2. exactly at 00:00:05 of the next local day (calendar rollover)
 *   3. the window regains focus / the document becomes visible again
 *
 * (3) is not redundant: `setTimeout` does not fire on schedule across a
 * system suspend/hibernate, so a laptop closed overnight would otherwise wake
 * up with a stale label until the next tick.
 *
 * NOTE: deliberately not called `useNow` — @vueuse/nuxt already auto-imports a
 * `useNow` composable and the names would collide.
 */

import { readonly, ref } from "vue";

const TICK_INTERVAL_MS = 1000;

const nowRef = ref(Date.now());

let intervalId: null | ReturnType<typeof setInterval> = null;
let midnightTimeoutId: null | ReturnType<typeof setTimeout> = null;
let initialized = false;

const tick = () => {
  nowRef.value = Date.now();
};

/** Schedule a tick just after local midnight, then re-arm for the next day. */
const scheduleMidnight = () => {
  if (midnightTimeoutId !== null) clearTimeout(midnightTimeoutId);

  const current = new Date();
  const nextMidnight = new Date(
    current.getFullYear(),
    current.getMonth(),
    current.getDate() + 1,
    0,
    0,
    5,
    0
  );

  const delay = Math.max(1000, nextMidnight.getTime() - Date.now());

  midnightTimeoutId = setTimeout(() => {
    tick();
    scheduleMidnight();
  }, delay);
};

const startInterval = () => {
  if (intervalId !== null) return;
  intervalId = setInterval(tick, TICK_INTERVAL_MS);
};

const stopInterval = () => {
  if (intervalId === null) return;
  clearInterval(intervalId);
  intervalId = null;
};

/** Re-sync after focus / visibility change (handles resume from sleep). */
const resync = () => {
  tick();
  scheduleMidnight();
};

const handleVisibilityChange = () => {
  if (document.hidden) {
    // nothing is on screen, no point burning a timer
    stopInterval();
    return;
  }

  resync();
  startInterval();
};

const init = () => {
  if (initialized || typeof window === "undefined") return;
  initialized = true;

  tick();
  scheduleMidnight();
  startInterval();

  window.addEventListener("focus", resync);
  document.addEventListener("visibilitychange", handleVisibilityChange);
};

/**
 * Returns the current timestamp as a readonly ref that updates over time.
 * Read `.value` inside a `computed()` so the computed invalidates by itself.
 */
export const useLiveTime = () => {
  init();
  return readonly(nowRef);
};

/** Test / teardown helper. */
export const _stopLiveTime = () => {
  stopInterval();
  if (midnightTimeoutId !== null) clearTimeout(midnightTimeoutId);
  midnightTimeoutId = null;

  if (typeof window !== "undefined") {
    window.removeEventListener("focus", resync);
    document.removeEventListener("visibilitychange", handleVisibilityChange);
  }

  initialized = false;
};
