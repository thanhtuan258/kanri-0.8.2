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

import { describe, expect, it } from "vitest";

import {
  calendarDaysUntil,
  formatRelativeDueDate,
  isDueDateOverdue,
  sortCardsByDueDate,
  startOfDay,
} from "./dueDateUtils";

const at = (iso: string) => new Date(iso);

describe("startOfDay", () => {
  it("normalises to local midnight", () => {
    const result = new Date(startOfDay(at("2026-08-11T23:47:12")));
    expect(result.getHours()).toBe(0);
    expect(result.getMinutes()).toBe(0);
    expect(result.getSeconds()).toBe(0);
    expect(result.getMilliseconds()).toBe(0);
    expect(result.getDate()).toBe(11);
  });
});

describe("calendarDaysUntil", () => {
  it("counts calendar days, not elapsed milliseconds", () => {
    // 9 hours apart, but a day boundary in between -> 1 day
    expect(
      calendarDaysUntil(at("2026-08-12T08:00:00"), at("2026-08-11T23:00:00"))
    ).toBe(1);
  });

  it("returns 0 for the same calendar day regardless of time", () => {
    expect(
      calendarDaysUntil(at("2026-08-11T23:59:00"), at("2026-08-11T00:01:00"))
    ).toBe(0);
  });

  it("returns a negative value once the due day has passed", () => {
    expect(
      calendarDaysUntil(at("2026-08-09T12:00:00"), at("2026-08-11T00:30:00"))
    ).toBe(-2);
  });

  // This is the regression the fix is about: the label must change when the
  // clock crosses midnight even though the due date itself never moved.
  it("rolls over when the day changes", () => {
    const due = at("2026-08-12T00:00:00");
    expect(calendarDaysUntil(due, at("2026-08-11T23:59:59"))).toBe(1);
    expect(calendarDaysUntil(due, at("2026-08-12T00:00:01"))).toBe(0);
  });
});

describe("isDueDateOverdue", () => {
  it("is false before the due instant and true after", () => {
    const due = at("2026-08-11T00:00:00");
    expect(isDueDateOverdue(due, at("2026-08-10T23:59:59"))).toBe(false);
    expect(isDueDateOverdue(due, at("2026-08-11T00:00:01"))).toBe(true);
  });
});

describe("formatRelativeDueDate", () => {
  it("uses day granularity across calendar days", () => {
    expect(
      formatRelativeDueDate(
        at("2026-08-12T08:00:00"),
        at("2026-08-11T23:00:00"),
        "en"
      )
    ).toBe("tomorrow");

    expect(
      formatRelativeDueDate(
        at("2026-08-15T08:00:00"),
        at("2026-08-11T10:00:00"),
        "en"
      )
    ).toBe("in 4 days");

    expect(
      formatRelativeDueDate(
        at("2026-08-10T08:00:00"),
        at("2026-08-11T10:00:00"),
        "en"
      )
    ).toBe("yesterday");
  });

  it("falls back to hours and minutes within the same day", () => {
    expect(
      formatRelativeDueDate(
        at("2026-08-11T18:00:00"),
        at("2026-08-11T15:00:00"),
        "en"
      )
    ).toBe("in 3 hours");

    expect(
      formatRelativeDueDate(
        at("2026-08-11T15:20:00"),
        at("2026-08-11T15:00:00"),
        "en"
      )
    ).toBe("in 20 minutes");
  });

  it("localises through Intl", () => {
    const result = formatRelativeDueDate(
      at("2026-08-15T08:00:00"),
      at("2026-08-11T10:00:00"),
      "de"
    );
    expect(result).toContain("4");
    expect(result).not.toBe("in 4 days");
  });
});

describe("sortCardsByDueDate", () => {
  const cards = [
    { dueDate: at("2026-08-20T10:00:00"), name: "later" },
    { dueDate: null, name: "undated a" },
    { dueDate: at("2026-08-11T10:00:00"), name: "soonest" },
    { dueDate: undefined, name: "undated b" },
    { dueDate: at("2026-08-15T10:00:00"), name: "middle" },
  ];

  it("puts the earliest due date first", () => {
    expect(sortCardsByDueDate(cards).map((c) => c.name)).toEqual([
      "soonest",
      "middle",
      "later",
      "undated a",
      "undated b",
    ]);
  });

  it("keeps undated cards at the bottom when reversed", () => {
    expect(sortCardsByDueDate(cards, "desc").map((c) => c.name)).toEqual([
      "later",
      "middle",
      "soonest",
      "undated a",
      "undated b",
    ]);
  });

  it("does not mutate the input array", () => {
    const original = cards.map((c) => c.name);
    sortCardsByDueDate(cards);
    expect(cards.map((c) => c.name)).toEqual(original);
  });
});
