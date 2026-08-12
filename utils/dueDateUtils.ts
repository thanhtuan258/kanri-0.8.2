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

export const MS_PER_DAY = 86_400_000;
export const MS_PER_HOUR = 3_600_000;
export const MS_PER_MINUTE = 60_000;

type DateLike = Date | number | string;

/** Nuxt i18n locale codes -> BCP 47 tags understood by Intl. */
const LOCALE_MAP: Record<string, string> = {
  de: "de-DE",
  en: "en-US",
  es: "es-ES",
  fr: "fr-FR",
  pt_br: "pt-BR",
  ru: "ru-RU",
  tr: "tr-TR",
  uk: "uk-UA",
  zh_cn: "zh-CN",
};

export const toIntlLocale = (locale: string): string =>
  LOCALE_MAP[locale] ?? locale.replace("_", "-");

const rtfCache = new Map<string, Intl.RelativeTimeFormat>();

const getRelativeTimeFormat = (locale: string): Intl.RelativeTimeFormat => {
  const tag = toIntlLocale(locale);
  let rtf = rtfCache.get(tag);

  if (!rtf) {
    rtf = new Intl.RelativeTimeFormat(tag, { numeric: "auto" });
    rtfCache.set(tag, rtf);
  }

  return rtf;
};

/** Normalise a date to 00:00:00.000 local time. */
export const startOfDay = (input: DateLike): number => {
  const date = new Date(input);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
};

/**
 * Whole calendar days between `from` and `due`.
 *   > 0 -> upcoming | 0 -> same day | < 0 -> overdue
 *
 * Comparing day boundaries (instead of raw millisecond deltas) is what makes
 * "23:00 today -> 08:00 tomorrow" read as 1 day instead of 0. Rounding the
 * quotient also absorbs DST days that are 23 or 25 hours long.
 */
export const calendarDaysUntil = (
  due: DateLike,
  from: DateLike = Date.now()
): number => Math.round((startOfDay(due) - startOfDay(from)) / MS_PER_DAY);

export const isDueDateOverdue = (
  due: DateLike,
  from: DateLike = Date.now()
): boolean => new Date(due).getTime() - new Date(from).getTime() <= 0;

/**
 * Localised relative countdown, e.g. "in 3 days", "tomorrow", "2 hours ago".
 *
 * `from` must come from the reactive clock (`useLiveTime()`), otherwise the
 * caller reintroduces the frozen-countdown bug.
 */
export const formatRelativeDueDate = (
  due: DateLike,
  from: DateLike = Date.now(),
  locale = "en"
): string => {
  const rtf = getRelativeTimeFormat(locale);
  const days = calendarDaysUntil(due, from);

  // Different calendar day -> day granularity is what the user cares about.
  if (days !== 0) return rtf.format(days, "day");

  // Same calendar day -> fall through to hours / minutes / seconds.
  const diff = new Date(due).getTime() - new Date(from).getTime();
  const sign = diff < 0 ? -1 : 1;
  const absDiff = Math.abs(diff);

  if (absDiff >= MS_PER_HOUR) {
    return rtf.format(sign * Math.round(absDiff / MS_PER_HOUR), "hour");
  }

  if (absDiff >= MS_PER_MINUTE) {
    return rtf.format(sign * Math.round(absDiff / MS_PER_MINUTE), "minute");
  }

  return rtf.format(sign * Math.max(1, Math.round(absDiff / 1000)), "second");
};

export const formatAbsoluteDueDate = (
  due: DateLike,
  locale = "en"
): string => new Date(due).toLocaleDateString(toIntlLocale(locale));

/** Millisecond timestamp of a due date, or null when unset / unparseable. */
const dueTimestamp = (due: DateLike | null | undefined): null | number => {
  if (due === null || due === undefined || due === "") return null;

  const time = new Date(due).getTime();
  return Number.isNaN(time) ? null : time;
};

/**
 * Sort cards by due date without mutating the input array.
 *
 * Cards without a due date always sink to the bottom, regardless of direction.
 * Array.prototype.sort is stable, so cards that compare equal (including all
 * the undated ones) keep the manual order they already had.
 */
export const sortCardsByDueDate = <T extends { dueDate?: DateLike | null }>(
  cards: ReadonlyArray<T>,
  direction: "asc" | "desc" = "asc"
): Array<T> => {
  const factor = direction === "desc" ? -1 : 1;

  return [...cards].sort((a, b) => {
    const aTime = dueTimestamp(a.dueDate);
    const bTime = dueTimestamp(b.dueDate);

    if (aTime === null && bTime === null) return 0;
    if (aTime === null) return 1;
    if (bTime === null) return -1;

    return (aTime - bTime) * factor;
  });
};
