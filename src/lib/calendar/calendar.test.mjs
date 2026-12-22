import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SRC_DIR = path.resolve(import.meta.dirname, "..", "..");

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const target = path.join(SRC_DIR, `${specifier.slice(2)}.ts`);
      return nextResolve(pathToFileURL(target).href, context);
    }
    return nextResolve(specifier, context);
  },
});

const {
  addDaysIso,
  addMonthsIso,
  enumerateIsoDates,
  formatDayLabel,
  formatMonthYearLabel,
  formatWeekRangeLabel,
  getDashboardDateContext,
  getMonthGridRange,
  getOrderedWeekdays,
  getVisibleCalendarRange,
  getWeekday,
  getWeekRange,
  isValidIsoDate,
  parseCalendarView,
  resolveAnchorDateIso,
} = await import("@/lib/calendar/dates");

const {
  buildCalendarSchedule,
  formatMinutesToClock,
  formatTimeBlockRange,
  projectHabitsByDate,
  projectLearningDeadlinesByDate,
  projectTasksByDate,
  projectTimeBlocksByDate,
} = await import("@/lib/calendar/schedule");

describe("Calendar date validation and arithmetic", () => {
  it("validates ISO calendar dates including leap years and rejects invalid inputs", () => {
    assert.equal(isValidIsoDate("2026-12-22"), true);
    assert.equal(isValidIsoDate("2024-02-29"), true); // leap year
    assert.equal(isValidIsoDate("2000-02-29"), true); // 400-year leap year

    assert.equal(isValidIsoDate("2026-02-29"), false); // non-leap year
    assert.equal(isValidIsoDate("1900-02-29"), false); // century non-leap year
    assert.equal(isValidIsoDate("2026-04-31"), false);
    assert.equal(isValidIsoDate("2026-00-10"), false);
    assert.equal(isValidIsoDate("2026-13-01"), false);
    assert.equal(isValidIsoDate("2026-1-5"), false);
    assert.equal(isValidIsoDate("2026-12-22T00:00:00Z"), false);
    assert.equal(isValidIsoDate(""), false);
    assert.equal(isValidIsoDate(null), false);
    assert.equal(isValidIsoDate(undefined), false);
    assert.equal(isValidIsoDate(20261222), false);
  });

  it("determines weekdays using the Sunday = 0 convention", () => {
    assert.equal(getWeekday("2026-12-20"), 0); // Sunday
    assert.equal(getWeekday("2026-12-21"), 1); // Monday
    assert.equal(getWeekday("2026-12-22"), 2); // Tuesday
    assert.equal(getWeekday("2026-12-26"), 6); // Saturday
    assert.equal(getWeekday("2024-02-29"), 4); // Thursday

    assert.throws(() => getWeekday("2026-02-29"), RangeError);
  });

  it("adds and subtracts days across month, year, and leap-year boundaries", () => {
    assert.equal(addDaysIso("2026-12-31", 1), "2027-01-01");
    assert.equal(addDaysIso("2027-01-01", -1), "2026-12-31");
    assert.equal(addDaysIso("2024-02-28", 1), "2024-02-29");
    assert.equal(addDaysIso("2024-02-29", 1), "2024-03-01");
    assert.equal(addDaysIso("2026-02-28", 1), "2026-03-01");
    assert.equal(addDaysIso("2026-03-01", -1), "2026-02-28");
    assert.equal(addDaysIso("2026-12-22", 0), "2026-12-22");

    assert.throws(() => addDaysIso("2026-02-29", 1), RangeError);
    assert.throws(() => addDaysIso("2026-12-22", 1.5), RangeError);
  });

  it("shifts months with end-of-month clamping", () => {
    assert.equal(addMonthsIso("2026-01-31", 1), "2026-02-28");
    assert.equal(addMonthsIso("2024-01-31", 1), "2024-02-29");
    assert.equal(addMonthsIso("2026-03-31", -1), "2026-02-28");
    assert.equal(addMonthsIso("2026-01-15", -1), "2025-12-15");
    assert.equal(addMonthsIso("2026-12-15", 1), "2027-01-15");

    assert.throws(() => addMonthsIso("2026-12-22", Number.NaN), RangeError);
  });

  it("enumerates inclusive date ranges and returns empty array for reversed ranges", () => {
    assert.deepEqual(enumerateIsoDates("2026-12-30", "2027-01-02"), [
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
    assert.deepEqual(enumerateIsoDates("2026-12-22", "2026-12-22"), [
      "2026-12-22",
    ]);
    assert.deepEqual(enumerateIsoDates("2026-12-25", "2026-12-22"), []);
  });
});

describe("Week and month grid boundaries", () => {
  it("computes week boundaries for Monday, Sunday, Saturday, and invalid fallback", () => {
    // 2026-12-30 is Wednesday
    const mondayWeek = getWeekRange("2026-12-30", 1);
    assert.equal(mondayWeek.weekStartsOn, 1);
    assert.equal(mondayWeek.startIso, "2026-12-28");
    assert.equal(mondayWeek.endIso, "2027-01-03");
    assert.equal(mondayWeek.dates.length, 7);

    const sundayWeek = getWeekRange("2026-12-30", 0);
    assert.equal(sundayWeek.weekStartsOn, 0);
    assert.equal(sundayWeek.startIso, "2026-12-27");
    assert.equal(sundayWeek.endIso, "2027-01-02");

    const saturdayWeek = getWeekRange("2026-12-30", 6);
    assert.equal(saturdayWeek.weekStartsOn, 6);
    assert.equal(saturdayWeek.startIso, "2026-12-26");
    assert.equal(saturdayWeek.endIso, "2027-01-01");

    const fallbackWeek = getWeekRange("2026-12-30", 99);
    assert.equal(fallbackWeek.weekStartsOn, 1);
    assert.equal(fallbackWeek.startIso, "2026-12-28");

    assert.deepEqual(getOrderedWeekdays(1), [1, 2, 3, 4, 5, 6, 0]);
    assert.deepEqual(getOrderedWeekdays(0), [0, 1, 2, 3, 4, 5, 6]);
  });

  it("computes month grids accurately for Monday and Sunday starts, including 4-week and leap months", () => {
    // February 2026 starts on Sunday (2026-02-01) and ends on Saturday (2026-02-28) -> exact 4 weeks on Sunday start
    const febSunday = getMonthGridRange("2026-02-14", 0);
    assert.equal(febSunday.monthIso, "2026-02");
    assert.equal(febSunday.monthStartIso, "2026-02-01");
    assert.equal(febSunday.monthEndIso, "2026-02-28");
    assert.equal(febSunday.gridStartIso, "2026-02-01");
    assert.equal(febSunday.gridEndIso, "2026-02-28");
    assert.equal(febSunday.weeks.length, 4);
    assert.equal(febSunday.dates.length, 28);

    // Same February 2026 with Monday start needs 6 leading days (Mon Jan 26 .. Sat Jan 31) and 1 trailing day (Sun Mar 1)
    const febMonday = getMonthGridRange("2026-02-14", 1);
    assert.equal(febMonday.gridStartIso, "2026-01-26");
    assert.equal(febMonday.gridEndIso, "2026-03-01");
    assert.equal(febMonday.weeks.length, 5);
    assert.equal(febMonday.dates.length, 35);

    // Leap February 2024: starts Thu Feb 1, ends Thu Feb 29
    const leapFebMonday = getMonthGridRange("2024-02-29", 1);
    assert.equal(leapFebMonday.monthEndIso, "2024-02-29");
    assert.equal(leapFebMonday.gridStartIso, "2024-01-29");
    assert.equal(leapFebMonday.gridEndIso, "2024-03-03");
    assert.equal(leapFebMonday.weeks.length, 5);

    // August 2026 starts Saturday (Aug 1), ends Monday (Aug 31) -> 6 weeks on Sunday start
    const augSunday = getMonthGridRange("2026-08-10", 0);
    assert.equal(augSunday.gridStartIso, "2026-07-26");
    assert.equal(augSunday.gridEndIso, "2026-09-05");
    assert.equal(augSunday.weeks.length, 6);
    assert.equal(augSunday.dates.length, 42);
  });

  it("parses view, resolves anchor dates safely, and formats labels deterministically", () => {
    assert.equal(parseCalendarView("week"), "week");
    assert.equal(parseCalendarView("month"), "month");
    assert.equal(parseCalendarView("invalid"), "month");
    assert.equal(parseCalendarView(["week", "month"]), "week");

    const tzContext = getDashboardDateContext({
      timezone: "Asia/Karachi",
      now: new Date("2026-12-21T20:30:00Z"), // Dec 22 in Karachi
    });
    assert.equal(tzContext.todayIso, "2026-12-22");
    assert.equal(resolveAnchorDateIso("2026-11-10", tzContext.todayIso), "2026-11-10");
    assert.equal(resolveAnchorDateIso("2026-02-29", tzContext.todayIso), "2026-12-22");
    assert.equal(resolveAnchorDateIso(undefined, tzContext.todayIso), "2026-12-22");

    const visibleWeek = getVisibleCalendarRange({
      view: "week",
      anchorDateIso: "2026-12-22",
      weekStartsOn: 1,
    });
    assert.equal(visibleWeek.startIso, "2026-12-21");
    assert.equal(visibleWeek.endIso, "2026-12-27");
    assert.equal(visibleWeek.dates.length, 7);

    assert.equal(formatMonthYearLabel("2026-12-22"), "December 2026");
    assert.equal(
      formatWeekRangeLabel("2026-12-21", "2026-12-27"),
      "Dec 21–27, 2026"
    );
    assert.equal(
      formatWeekRangeLabel("2026-12-28", "2027-01-03"),
      "Dec 28, 2026 – Jan 3, 2027"
    );
    assert.equal(formatDayLabel("2026-12-22"), "Tuesday, December 22, 2026");
  });
});

describe("Calendar projection helpers", () => {
  it("projects tasks by due date, excludes null/out-of-range/archived, sorts deterministically, and never mutates input", () => {
    const tasks = Object.freeze([
      Object.freeze({
        id: "t-done",
        title: "Already done",
        status: "done",
        priority: 1,
        due_date: "2026-12-21",
        sort_order: 0,
      }),
      Object.freeze({
        id: "t-low",
        title: "Low priority",
        status: "todo",
        priority: 4,
        due_date: "2026-12-21",
        sort_order: 0,
      }),
      Object.freeze({
        id: "t-urgent",
        title: "Urgent overdue",
        status: "in_progress",
        priority: 1,
        due_date: "2026-12-21",
        sort_order: 1,
      }),
      Object.freeze({
        id: "t-archived",
        title: "Archived task",
        status: "archived",
        priority: 1,
        due_date: "2026-12-21",
        sort_order: 0,
      }),
      Object.freeze({
        id: "t-null",
        title: "No due date",
        status: "todo",
        priority: 2,
        due_date: null,
        sort_order: 0,
      }),
      Object.freeze({
        id: "t-out",
        title: "Next month",
        status: "todo",
        priority: 2,
        due_date: "2027-01-15",
        sort_order: 0,
      }),
    ]);

    const projected = projectTasksByDate(tasks, {
      startIso: "2026-12-21",
      endIso: "2026-12-27",
      todayIso: "2026-12-22",
    });

    assert.deepEqual(Object.keys(projected), ["2026-12-21"]);
    assert.deepEqual(
      projected["2026-12-21"].map((p) => p.task.id),
      ["t-urgent", "t-low", "t-done"]
    );
    assert.equal(projected["2026-12-21"][0].isOverdue, true);
    assert.equal(projected["2026-12-21"][0].isCompleted, false);
    assert.equal(projected["2026-12-21"][2].isCompleted, true);
    assert.equal(projected["2026-12-21"][2].isOverdue, false);
    // Original object reference preserved without mutation
    assert.equal(projected["2026-12-21"][0].task, tasks[2]);
  });

  it("projects learning deadlines by target_date and handles null, overdue, and completed states", () => {
    const items = Object.freeze([
      Object.freeze({
        id: "l-completed",
        title: "Completed book",
        item_type: "book",
        status: "completed",
        unit_label: "chapters",
        total_units: 10,
        completed_units: 10,
        target_date: "2026-12-21",
        sort_order: 0,
      }),
      Object.freeze({
        id: "l-active",
        title: "Active course",
        item_type: "course",
        status: "active",
        unit_label: "lessons",
        total_units: 20,
        completed_units: 8,
        target_date: "2026-12-21",
        sort_order: 1,
      }),
      Object.freeze({
        id: "l-null",
        title: "Open-ended skill",
        item_type: "skill",
        status: "active",
        unit_label: "hours",
        total_units: null,
        completed_units: 5,
        target_date: null,
        sort_order: 0,
      }),
    ]);

    const projected = projectLearningDeadlinesByDate(items, {
      startIso: "2026-12-21",
      endIso: "2026-12-27",
      todayIso: "2026-12-22",
    });

    assert.deepEqual(Object.keys(projected), ["2026-12-21"]);
    assert.deepEqual(
      projected["2026-12-21"].map((p) => p.item.id),
      ["l-active", "l-completed"]
    );
    assert.equal(projected["2026-12-21"][0].isOverdue, true);
    assert.equal(projected["2026-12-21"][1].isCompleted, true);
    assert.equal(projected["2026-12-21"][1].isOverdue, false);
    assert.equal(projected["2026-12-21"][0].item, items[1]);
  });

  it("projects habits by weekday schedule and completion logs across daily and weekly frequencies", () => {
    const habits = Object.freeze([
      Object.freeze({
        id: "h-daily",
        name: "Drink Water",
        frequency: "daily",
        target_count: 2,
        days_of_week: null, // every day
        color: "#0ea5e9",
        archived_at: null,
        sort_order: 0,
      }),
      Object.freeze({
        id: "h-mon-wed",
        name: "Gym",
        frequency: "weekly",
        target_count: 2,
        days_of_week: [1, 3], // Mon, Wed
        color: "#10b981",
        archived_at: null,
        sort_order: 1,
      }),
      Object.freeze({
        id: "h-archived",
        name: "Old Habit",
        frequency: "daily",
        target_count: 1,
        days_of_week: null,
        color: null,
        archived_at: "2026-12-01T00:00:00Z",
        sort_order: 0,
      }),
    ]);

    const logs = Object.freeze([
      Object.freeze({ habit_id: "h-daily", log_date: "2026-12-21", count: 2 }),
      Object.freeze({ habit_id: "h-daily", log_date: "2026-12-22", count: 1 }),
      Object.freeze({ habit_id: "h-mon-wed", log_date: "2026-12-21", count: 1 }),
      Object.freeze({ habit_id: "h-mon-wed", log_date: "2026-12-23", count: 1 }),
      Object.freeze({ habit_id: "h-daily", log_date: "not-a-date", count: 5 }),
    ]);

    // Week Mon 2026-12-21 .. Sun 2026-12-27
    const projected = projectHabitsByDate(habits, logs, {
      startIso: "2026-12-21",
      endIso: "2026-12-27",
      weekStartsOn: 1,
    });

    // Monday 2026-12-21: both h-daily and h-mon-wed scheduled (h-archived excluded)
    assert.deepEqual(
      projected["2026-12-21"].map((h) => h.habit.id),
      ["h-daily", "h-mon-wed"]
    );
    assert.equal(projected["2026-12-21"][0].loggedCount, 2);
    assert.equal(projected["2026-12-21"][0].isCompleted, true);
    assert.equal(projected["2026-12-21"][1].loggedCount, 1);
    assert.equal(projected["2026-12-21"][1].weekCount, 2);
    assert.equal(projected["2026-12-21"][1].isCheckedInOnDay, true);
    assert.equal(projected["2026-12-21"][1].isCompleted, true);

    // Tuesday 2026-12-22: only h-daily scheduled; logged 1 of 2 -> checked in, not completed
    assert.deepEqual(
      projected["2026-12-22"].map((h) => h.habit.id),
      ["h-daily"]
    );
    assert.equal(projected["2026-12-22"][0].loggedCount, 1);
    assert.equal(projected["2026-12-22"][0].isCheckedInOnDay, true);
    assert.equal(projected["2026-12-22"][0].isCompleted, false);

    // Thursday 2026-12-24: only h-daily scheduled; logged 0
    assert.equal(projected["2026-12-24"][0].loggedCount, 0);
    assert.equal(projected["2026-12-24"][0].isCheckedInOnDay, false);
    assert.equal(projected["2026-12-24"][0].isCompleted, false);
  });

  it("builds a complete calendar schedule with day buckets, flags, and totals", () => {
    const week = getWeekRange("2026-12-22", 1);
    const schedule = buildCalendarSchedule({
      dates: week.dates,
      todayIso: "2026-12-22",
      currentMonthIso: "2026-12",
      weekStartsOn: 1,
      tasks: [
        {
          id: "t1",
          title: "Submit report",
          status: "todo",
          priority: 2,
          due_date: "2026-12-22",
          sort_order: 0,
        },
      ],
      learningItems: [
        {
          id: "l1",
          title: "Finish Postgres chapter",
          item_type: "book",
          status: "active",
          unit_label: "chapters",
          total_units: 12,
          completed_units: 6,
          target_date: "2026-12-24",
          sort_order: 0,
        },
      ],
      habits: [
        {
          id: "h1",
          name: "Read 20m",
          frequency: "daily",
          target_count: 1,
          days_of_week: [2, 4], // Tue, Thu
          color: "#6366f1",
          archived_at: null,
          sort_order: 0,
        },
      ],
      habitLogs: [{ habit_id: "h1", log_date: "2026-12-22", count: 1 }],
    });

    assert.equal(schedule.days.length, 7);
    assert.equal(schedule.daysByIso["2026-12-22"].isToday, true);
    assert.equal(schedule.daysByIso["2026-12-22"].isCurrentMonth, true);
    assert.deepEqual(schedule.daysByIso["2026-12-22"].counts, {
      timeBlocks: 0,
      tasks: 1,
      learningDeadlines: 0,
      scheduledHabits: 1,
      completedHabits: 1,
      totalItems: 2,
    });
    assert.deepEqual(schedule.daysByIso["2026-12-24"].counts, {
      timeBlocks: 0,
      tasks: 0,
      learningDeadlines: 1,
      scheduledHabits: 1,
      completedHabits: 0,
      totalItems: 2,
    });
    assert.deepEqual(schedule.totals, {
      timeBlocks: 0,
      tasks: 1,
      learningDeadlines: 1,
      scheduledHabitOccurrences: 2,
      completedHabitOccurrences: 1,
    });
  });

  it("projects time blocks ordered by start_minutes, formats wall-clock times, and preserves overlaps", () => {
    assert.equal(formatMinutesToClock(0), "00:00");
    assert.equal(formatMinutesToClock(545), "09:05");
    assert.equal(formatMinutesToClock(1440), "24:00");
    assert.equal(formatTimeBlockRange(0, 1440), "00:00–24:00");

    const blocks = Object.freeze([
      Object.freeze({
        id: "b-late",
        title: "Evening Review",
        block_date: "2026-12-22",
        start_minutes: 1080,
        end_minutes: 1140,
        category: "personal",
        notes: null,
      }),
      Object.freeze({
        id: "b-overlap-2",
        title: "Overlap B",
        block_date: "2026-12-22",
        start_minutes: 540,
        end_minutes: 660,
        category: "task",
        notes: null,
      }),
      Object.freeze({
        id: "b-overlap-1",
        title: "Overlap A",
        block_date: "2026-12-22",
        start_minutes: 540,
        end_minutes: 600,
        category: "focus",
        notes: "Deep work",
      }),
      Object.freeze({
        id: "b-out",
        title: "Out of range",
        block_date: "2027-01-05",
        start_minutes: 600,
        end_minutes: 660,
        category: "focus",
        notes: null,
      }),
    ]);

    const projected = projectTimeBlocksByDate(blocks, {
      startIso: "2026-12-21",
      endIso: "2026-12-27",
    });

    assert.deepEqual(Object.keys(projected), ["2026-12-22"]);
    assert.deepEqual(
      projected["2026-12-22"].map((b) => b.id),
      ["b-overlap-1", "b-overlap-2", "b-late"]
    );
  });
});
