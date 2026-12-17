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
  DEFAULT_DASHBOARD_TIMEZONE,
  DEFAULT_DASHBOARD_WEEK_STARTS_ON,
  formatTimestampToLocalDateIso,
  getDailyGreeting,
  getDashboardDateContext,
} = await import("@/lib/dashboard/date-context");

const {
  buildDashboardBriefing,
  buildFinanceBriefingSection,
  buildHabitsBriefingSection,
  buildLearningBriefingSection,
  buildTasksBriefingSection,
} = await import("@/lib/dashboard/briefing");

describe("Dashboard shared date context", () => {
  it("handles timezone boundaries and invalid timezone fallback", () => {
    // 2026-12-16T20:30:00Z is Dec 17 01:30 in Asia/Karachi (+05:00) and Dec 16 15:30 in America/New_York (-05:00)
    const instant = new Date("2026-12-16T20:30:00Z");

    const karachi = getDashboardDateContext({
      timezone: "Asia/Karachi",
      now: instant,
    });
    assert.equal(karachi.timezone, "Asia/Karachi");
    assert.equal(karachi.todayIso, "2026-12-17");
    assert.equal(karachi.todayWeekday, 4); // Thursday
    assert.equal(karachi.localHour, 1);

    const newYork = getDashboardDateContext({
      timezone: "America/New_York",
      now: instant,
    });
    assert.equal(newYork.timezone, "America/New_York");
    assert.equal(newYork.todayIso, "2026-12-16");
    assert.equal(newYork.todayWeekday, 3); // Wednesday
    assert.equal(newYork.localHour, 15);

    const fallback = getDashboardDateContext({
      timezone: "Not/A_Timezone",
      weekStartsOn: 99,
      now: instant,
    });
    assert.equal(fallback.timezone, DEFAULT_DASHBOARD_TIMEZONE);
    assert.equal(fallback.weekStartsOn, DEFAULT_DASHBOARD_WEEK_STARTS_ON);
    assert.equal(fallback.todayIso, "2026-12-17");
  });

  it("computes week boundaries for Monday, Sunday, Saturday starts and year crossings", () => {
    // 2026-12-30 is Wednesday
    const dec30 = new Date("2026-12-30T10:00:00Z");

    const mondayStart = getDashboardDateContext({
      timezone: "UTC",
      weekStartsOn: 1,
      now: dec30,
    });
    assert.equal(mondayStart.weekStartIso, "2026-12-28");
    assert.equal(mondayStart.weekEndIso, "2027-01-03");

    const sundayStart = getDashboardDateContext({
      timezone: "UTC",
      weekStartsOn: 0,
      now: dec30,
    });
    assert.equal(sundayStart.weekStartIso, "2026-12-27");
    assert.equal(sundayStart.weekEndIso, "2027-01-02");

    const saturdayStart = getDashboardDateContext({
      timezone: "UTC",
      weekStartsOn: 6,
      now: dec30,
    });
    assert.equal(saturdayStart.weekStartIso, "2026-12-26");
    assert.equal(saturdayStart.weekEndIso, "2027-01-01");
  });

  it("computes month boundaries including December rollover and leap-year February", () => {
    const dec = getDashboardDateContext({
      timezone: "UTC",
      now: new Date("2026-12-16T12:00:00Z"),
    });
    assert.equal(dec.currentMonthIso, "2026-12");
    assert.equal(dec.monthStartIso, "2026-12-01");
    assert.equal(dec.monthEndIso, "2027-01-01");
    assert.equal(dec.monthLastDayIso, "2026-12-31");

    const leapFeb = getDashboardDateContext({
      timezone: "UTC",
      now: new Date("2028-02-15T12:00:00Z"),
    });
    assert.equal(leapFeb.monthStartIso, "2028-02-01");
    assert.equal(leapFeb.monthEndIso, "2028-03-01");
    assert.equal(leapFeb.monthLastDayIso, "2028-02-29");

    const nonLeapFeb = getDashboardDateContext({
      timezone: "UTC",
      now: new Date("2026-02-15T12:00:00Z"),
    });
    assert.equal(nonLeapFeb.monthLastDayIso, "2026-02-28");
  });

  it("generates local-time greetings and converts timestamps to local dates", () => {
    assert.deepEqual(getDailyGreeting(5, "Usama"), {
      salutation: "Good morning",
      fullGreeting: "Good morning, Usama",
    });
    assert.deepEqual(getDailyGreeting(12, "  Usama  "), {
      salutation: "Good afternoon",
      fullGreeting: "Good afternoon, Usama",
    });
    assert.deepEqual(getDailyGreeting(17, ""), {
      salutation: "Good evening",
      fullGreeting: "Good evening",
    });
    assert.deepEqual(getDailyGreeting(2, null), {
      salutation: "Good evening",
      fullGreeting: "Good evening",
    });

    assert.equal(
      formatTimestampToLocalDateIso("2026-12-16T21:00:00Z", "Asia/Karachi"),
      "2026-12-17"
    );
    assert.equal(
      formatTimestampToLocalDateIso("invalid-ts", "Asia/Karachi"),
      null
    );
  });
});

describe("Dashboard briefing aggregation helpers", () => {
  const dateCtx = getDashboardDateContext({
    timezone: "Asia/Karachi",
    weekStartsOn: 1,
    now: new Date("2026-12-16T09:00:00Z"), // Wed 2026-12-16 14:00 PKT, week 2026-12-14..2026-12-20
  });

  it("computes task counts (overdue, due today, completed today) and focus ordering", () => {
    const section = buildTasksBriefingSection(
      [
        {
          id: "t1",
          title: "Due today low",
          status: "todo",
          priority: 4,
          due_date: "2026-12-16",
          completed_at: null,
          sort_order: 0,
        },
        {
          id: "t2",
          title: "Overdue urgent",
          status: "in_progress",
          priority: 1,
          due_date: "2026-12-14",
          completed_at: null,
          sort_order: 0,
        },
        {
          id: "t3",
          title: "Future open",
          status: "todo",
          priority: 1,
          due_date: "2026-12-20",
          completed_at: null,
          sort_order: 0,
        },
        {
          id: "t4",
          // 2026-12-15T20:00:00Z is 2026-12-16 01:00 PKT -> counts as completed today in Asia/Karachi!
          title: "Completed early morning PKT",
          status: "done",
          priority: 2,
          due_date: "2026-12-16",
          completed_at: "2026-12-15T20:00:00Z",
          sort_order: 0,
        },
        {
          id: "t5",
          title: "Completed yesterday PKT",
          status: "done",
          priority: 2,
          due_date: "2026-12-15",
          completed_at: "2026-12-15T18:00:00Z", // 23:00 PKT Dec 15
          sort_order: 0,
        },
        {
          id: "t6",
          title: "Archived overdue",
          status: "archived",
          priority: 1,
          due_date: "2026-12-10",
          completed_at: null,
          sort_order: 0,
        },
      ],
      dateCtx
    );

    assert.equal(section.overdueCount, 1);
    assert.equal(section.dueTodayCount, 1);
    assert.equal(section.completedTodayCount, 1);
    assert.equal(section.openCount, 3);
    assert.deepEqual(
      section.focusTasks.map((t) => t.id),
      ["t2", "t1"]
    );
    assert.equal(section.focusTasks[0].isOverdue, true);
    assert.equal(section.focusTasks[1].isDueToday, true);
  });

  it("computes habit progress respecting schedule, weekly targets, and archived state", () => {
    const section = buildHabitsBriefingSection(
      [
        {
          id: "h1",
          name: "Read 20 mins",
          frequency: "daily",
          target_count: 1,
          days_of_week: null,
          color: "#10b981",
          archived_at: null,
          sort_order: 0,
        },
        {
          id: "h2",
          name: "Workout 3x/week",
          frequency: "weekly",
          target_count: 3,
          days_of_week: [1, 3, 5], // Mon, Wed, Fri (today is Wed = 3)
          color: "#0ea5e9",
          archived_at: null,
          sort_order: 1,
        },
        {
          id: "h3",
          name: "Sunday review",
          frequency: "daily",
          target_count: 1,
          days_of_week: [0], // Sunday only -> not scheduled today
          color: null,
          archived_at: null,
          sort_order: 2,
        },
        {
          id: "h4",
          name: "Archived habit",
          frequency: "daily",
          target_count: 1,
          days_of_week: null,
          color: null,
          archived_at: "2026-12-01T00:00:00Z",
          sort_order: 3,
        },
      ],
      [
        { habit_id: "h1", log_date: "2026-12-16", count: 1 }, // Completed today
        { habit_id: "h2", log_date: "2026-12-14", count: 1 }, // Monday in current week
        { habit_id: "h2", log_date: "2026-12-16", count: 1 }, // Today -> 2/3 weekly
        { habit_id: "h2", log_date: "2026-12-10", count: 5 }, // Outside current week -> ignored
      ],
      dateCtx
    );

    assert.equal(section.scheduledCount, 2);
    assert.equal(section.completedCount, 1);
    assert.equal(section.remainingCount, 1);
    assert.equal(section.completionPercentage, 50);
    // Incomplete habit ordered first
    assert.equal(section.items[0].habit.id, "h2");
    assert.equal(section.items[0].progress.current, 2);
    assert.equal(section.items[0].progress.isCompleted, false);
    assert.equal(section.items[1].habit.id, "h1");
    assert.equal(section.items[1].progress.isCompleted, true);
  });

  it("keeps finance currencies strictly separated with exact BigInt formatting", () => {
    const section = buildFinanceBriefingSection(
      [
        {
          currency: "JPY",
          total_income_minor: "150000",
          total_expense_minor: "150000",
          net_minor: "0",
          transaction_count: "4",
        },
        {
          currency: "PKR",
          total_income_minor: "25000000", // PKR 250,000.00
          total_expense_minor: "10000050", // PKR 100,000.50
          net_minor: "14999950", // PKR 149,999.50
          transaction_count: "12",
        },
        {
          currency: "KWD",
          total_income_minor: "100000", // KWD 100.000
          total_expense_minor: "125500", // KWD 125.500
          net_minor: "-25500", // -KWD 25.500
          transaction_count: "3",
        },
      ],
      "PKR",
      2
    );

    assert.equal(section.defaultCurrency, "PKR");
    assert.equal(section.hasMalformedData, false);
    assert.equal(section.pendingRecurringCount, 2);
    assert.equal(section.currencies.length, 3);

    // Default currency PKR must be prioritized first
    assert.equal(section.primarySummary?.currency, "PKR");
    assert.equal(section.primarySummary?.formattedIncome, "PKR 250,000.00");
    assert.equal(section.primarySummary?.formattedExpense, "PKR 100,000.50");
    assert.equal(section.primarySummary?.formattedNet, "PKR 149,999.50");
    assert.equal(section.primarySummary?.netDirection, "positive");

    // Remaining currencies sorted alphabetically: JPY, KWD
    assert.equal(section.currencies[1].currency, "JPY");
    assert.equal(section.currencies[1].formattedNet, "JPY 0");
    assert.equal(section.currencies[1].netDirection, "zero");

    assert.equal(section.currencies[2].currency, "KWD");
    assert.equal(section.currencies[2].formattedNet, "-KWD 25.500");
    assert.equal(section.currencies[2].netDirection, "negative");
  });

  it("aggregates learning active items and weekly session stats", () => {
    const section = buildLearningBriefingSection(
      [
        {
          id: "l1",
          title: "PostgreSQL Internals",
          item_type: "book",
          status: "active",
          unit_label: "chapters",
          total_units: 12,
          completed_units: 6,
          target_date: "2026-12-20",
          sort_order: 0,
        },
        {
          id: "l2",
          title: "Paused course",
          item_type: "course",
          status: "paused",
          unit_label: "lessons",
          total_units: 20,
          completed_units: 5,
          target_date: null,
          sort_order: 1,
        },
      ],
      [
        { session_date: "2026-12-14", minutes: 45, units_completed: 1 },
        { session_date: "2026-12-16", minutes: 50, units_completed: 2 },
        { session_date: "2026-12-10", minutes: 90, units_completed: 3 }, // Prior week -> excluded
      ],
      dateCtx,
      { totalActiveCount: 3 }
    );

    assert.equal(section.activeItemsCount, 3);
    assert.equal(section.activeItems.length, 1);
    assert.equal(section.activeItems[0].progress.percentage, 50);
    assert.equal(section.activeItems[0].targetStatus.label, "4 days left");
    assert.equal(section.weeklyStudyMinutes, 95);
    assert.equal(section.formattedWeeklyStudyTime, "1h 35m");
    assert.equal(section.weeklySessionCount, 2);
    assert.equal(section.weeklyUnitsCompleted, 3);
  });

  it("handles completely empty datasets and isolated section errors safely", () => {
    const briefing = buildDashboardBriefing({
      displayName: "   ",
      defaultCurrency: "INVALID",
      dateContext: dateCtx,
      tasks: { rows: [] },
      habits: { rows: [], weekLogs: [] },
      finance: {
        monthlyCurrencyRows: [],
        pendingRecurringCount: null,
        error: "Finance RPC unavailable.",
      },
      learning: { items: [], weekSessions: [] },
    });

    assert.equal(briefing.displayName, "Pilot");
    assert.equal(briefing.defaultCurrency, "PKR");
    assert.equal(briefing.greeting.fullGreeting, "Good afternoon, Pilot");

    assert.equal(briefing.tasks.overdueCount, 0);
    assert.equal(briefing.tasks.error, undefined);

    assert.equal(briefing.habits.scheduledCount, 0);
    assert.equal(briefing.habits.completionPercentage, null);

    assert.equal(briefing.finance.error, "Finance RPC unavailable.");
    assert.equal(briefing.finance.primarySummary, null);

    assert.equal(briefing.learning.activeItemsCount, 0);
    assert.equal(briefing.learning.formattedWeeklyStudyTime, "0m");
  });
});
