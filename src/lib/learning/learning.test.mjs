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
  createLearningItemSchema,
  createStudySessionSchema,
  deleteLearningItemSchema,
  deleteStudySessionSchema,
  extractLearningFieldErrors,
  updateLearningItemSchema,
  updateStudySessionSchema,
} = await import("@/lib/validations/learning");

const {
  computeItemSessionStats,
  computeLearningOverviewStats,
  computeLearningProgress,
  formatStudyMinutes,
  getLearningTodayIso,
  getTargetDateStatus,
  mapLearningDatabaseError,
} = await import("@/lib/learning/progress");

const VALID_UUID = "11111111-1111-4111-8111-111111111111";

describe("Learning Zod validation schemas", () => {
  it("parses valid learning item creation with defaults and trimming", () => {
    const res = createLearningItemSchema.safeParse({
      title: "  PostgreSQL Internals  ",
      item_type: "book",
      status: "planned",
      unit_label: "   ",
      total_units: "",
      completed_units: "",
      target_date: "",
      resource_url: "",
      notes: "   ",
    });

    assert.equal(res.success, true);
    assert.deepEqual(res.data, {
      title: "PostgreSQL Internals",
      item_type: "book",
      status: "planned",
      unit_label: "lessons",
      total_units: null,
      completed_units: 0,
      target_date: null,
      resource_url: null,
      notes: null,
    });
  });

  it("accepts manual initial completed_units, custom unit_label, target_date, and http/https resource_url", () => {
    const res = createLearningItemSchema.safeParse({
      title: "System Design",
      item_type: "course",
      status: "active",
      unit_label: "chapters",
      total_units: "12",
      completed_units: "5",
      target_date: "2027-01-15",
      resource_url: "https://example.com/course?id=1",
      notes: "Focus on replication",
    });

    assert.equal(res.success, true);
    assert.equal(res.data.total_units, 12);
    assert.equal(res.data.completed_units, 5);
    assert.equal(res.data.unit_label, "chapters");
    assert.equal(res.data.target_date, "2027-01-15");
    assert.equal(res.data.resource_url, "https://example.com/course?id=1");
  });

  it("rejects invalid learning item inputs with field-level errors", () => {
    const res = createLearningItemSchema.safeParse({
      title: "   ",
      item_type: "podcast",
      status: "dropped",
      unit_label: "x".repeat(41),
      total_units: "0",
      completed_units: "-2",
      target_date: "2026-02-30",
      resource_url: "javascript:alert(1)",
      notes: "n".repeat(5001),
    });

    assert.equal(res.success, false);
    const errors = extractLearningFieldErrors(res.error.issues);
    assert.ok(errors.title);
    assert.ok(errors.item_type);
    assert.ok(errors.status);
    assert.ok(errors.unit_label);
    assert.ok(errors.total_units);
    assert.ok(errors.completed_units);
    assert.ok(errors.target_date);
    assert.ok(errors.resource_url);
    assert.ok(errors.notes);
  });

  it("rejects non-integer numeric strings and unsafe URL schemes", () => {
    const badDecimal = createLearningItemSchema.safeParse({
      title: "Course",
      item_type: "course",
      status: "active",
      unit_label: "lessons",
      total_units: "12.5",
      completed_units: "3.2",
      target_date: "",
      resource_url: "ftp://example.com/book.pdf",
      notes: "",
    });
    assert.equal(badDecimal.success, false);
    const errors = extractLearningFieldErrors(badDecimal.error.issues);
    assert.ok(errors.total_units);
    assert.ok(errors.completed_units);
    assert.ok(errors.resource_url);
  });

  it("validates study session create/update/delete schemas strictly", () => {
    const validCreate = createStudySessionSchema.safeParse({
      learning_item_id: VALID_UUID,
      session_date: "2026-12-16",
      minutes: "45",
      units_completed: "",
      notes: "  Good focus  ",
    });
    assert.equal(validCreate.success, true);
    assert.equal(validCreate.data.minutes, 45);
    assert.equal(validCreate.data.units_completed, 0);
    assert.equal(validCreate.data.notes, "Good focus");

    // Blank minutes must fail (must not coerce "" -> 0)
    const blankMinutes = createStudySessionSchema.safeParse({
      learning_item_id: VALID_UUID,
      session_date: "2026-12-16",
      minutes: "",
      units_completed: "2",
      notes: "",
    });
    assert.equal(blankMinutes.success, false);
    assert.ok(extractLearningFieldErrors(blankMinutes.error.issues).minutes);

    // Minutes > 1440 and units_completed > 100000 rejected
    const overBounds = createStudySessionSchema.safeParse({
      learning_item_id: "not-a-uuid",
      session_date: "2026-04-31",
      minutes: "1441",
      units_completed: "100001",
      notes: "x".repeat(2001),
    });
    assert.equal(overBounds.success, false);
    const errors = extractLearningFieldErrors(overBounds.error.issues);
    assert.ok(errors.learning_item_id);
    assert.ok(errors.session_date);
    assert.ok(errors.minutes);
    assert.ok(errors.units_completed);
    assert.ok(errors.notes);

    // updateStudySessionSchema ignores any extra learning_item_id field
    const updateParsed = updateStudySessionSchema.safeParse({
      id: VALID_UUID,
      learning_item_id: "22222222-2222-4222-8222-222222222222",
      session_date: "2026-12-16",
      minutes: 60,
      units_completed: 2,
      notes: "",
    });
    assert.equal(updateParsed.success, true);
    assert.equal("learning_item_id" in updateParsed.data, false);

    assert.equal(updateLearningItemSchema.safeParse({ id: "bad" }).success, false);
    assert.equal(deleteLearningItemSchema.safeParse({ id: "bad" }).success, false);
    assert.equal(deleteStudySessionSchema.safeParse({ id: VALID_UUID }).success, true);
  });
});

describe("Learning progress and formatting helpers", () => {
  it("computes progress summary with and without total_units", () => {
    const partial = computeLearningProgress({
      completed_units: 5,
      total_units: 12,
      unit_label: "chapters",
    });
    assert.equal(partial.percentage, 42);
    assert.equal(partial.isTargetReached, false);
    assert.equal(partial.isOverTarget, false);
    assert.equal(partial.remainingUnits, 7);
    assert.equal(partial.formattedProgress, "5 / 12 chapters");

    const overTarget = computeLearningProgress({
      completed_units: 14,
      total_units: 12,
      unit_label: "chapters",
    });
    assert.equal(overTarget.percentage, 100);
    assert.equal(overTarget.isTargetReached, true);
    assert.equal(overTarget.isOverTarget, true);
    assert.equal(overTarget.remainingUnits, 0);
    assert.equal(overTarget.formattedProgress, "14 / 12 chapters");

    const untargeted = computeLearningProgress({
      completed_units: 8,
      total_units: null,
      unit_label: "hours",
    });
    assert.equal(untargeted.percentage, null);
    assert.equal(untargeted.remainingUnits, null);
    assert.equal(untargeted.formattedProgress, "8 hours completed");
  });

  it("formats study minutes cleanly", () => {
    assert.equal(formatStudyMinutes(0), "0m");
    assert.equal(formatStudyMinutes(-10), "0m");
    assert.equal(formatStudyMinutes(45), "45m");
    assert.equal(formatStudyMinutes(60), "1h");
    assert.equal(formatStudyMinutes(95), "1h 35m");
    assert.equal(formatStudyMinutes(1440), "24h");
  });

  it("aggregates session stats and overview stats", () => {
    const stats = computeItemSessionStats([
      { minutes: 30, units_completed: 2, session_date: "2026-12-14" },
      { minutes: 45, units_completed: 1, session_date: "2026-12-16" },
      { minutes: 15, units_completed: 0, session_date: "2026-12-15" },
    ]);
    assert.equal(stats.sessionCount, 3);
    assert.equal(stats.totalMinutes, 90);
    assert.equal(stats.formattedTotalTime, "1h 30m");
    assert.equal(stats.totalLoggedUnits, 3);
    assert.equal(stats.lastSessionDate, "2026-12-16");

    const overview = computeLearningOverviewStats([
      { status: "active", completed_units: 5, total_units: 10 }, // 50%
      { status: "completed", completed_units: 12, total_units: 10 }, // capped 100%
      { status: "planned", completed_units: 0, total_units: null }, // excluded from avg
      { status: "paused", completed_units: 0, total_units: 4 }, // 0%
    ]);
    assert.equal(overview.totalItems, 4);
    assert.equal(overview.activeCount, 1);
    assert.equal(overview.completedCount, 1);
    assert.equal(overview.plannedCount, 1);
    assert.equal(overview.pausedCount, 1);
    assert.equal(overview.averageCompletionPercentage, 50);
  });

  it("resolves local today ISO date and target date statuses", () => {
    const fixedNow = new Date("2026-12-16T20:30:00Z"); // 2026-12-17 01:30 in Asia/Karachi (+05:00)
    assert.equal(getLearningTodayIso("Asia/Karachi", fixedNow), "2026-12-17");
    assert.equal(getLearningTodayIso("UTC", fixedNow), "2026-12-16");
    assert.equal(getLearningTodayIso("Invalid/Zone", fixedNow), "2026-12-17");

    assert.equal(getTargetDateStatus(null, "2026-12-16", "active").state, "none");
    assert.equal(getTargetDateStatus("2026-12-10", "2026-12-16", "completed").state, "completed");
    assert.deepEqual(getTargetDateStatus("2026-12-14", "2026-12-16", "active"), {
      state: "overdue",
      daysDelta: -2,
      label: "2 days overdue",
    });
    assert.deepEqual(getTargetDateStatus("2026-12-16", "2026-12-16", "active"), {
      state: "today",
      daysDelta: 0,
      label: "Due today",
    });
    assert.deepEqual(getTargetDateStatus("2026-12-17", "2026-12-16", "planned"), {
      state: "upcoming",
      daysDelta: 1,
      label: "1 day left",
    });
  });

  it("maps PostgreSQL errors to user-safe messages", () => {
    assert.match(
      mapLearningDatabaseError(
        { code: "23503", message: "learning_sessions_item_owner_fkey" },
        "Fallback"
      ),
      /Learning item not found/
    );
    assert.match(
      mapLearningDatabaseError(
        { code: "23514", message: "learning_items_completed_units_valid" },
        "Fallback"
      ),
      /maximum allowed limit/
    );
    assert.equal(
      mapLearningDatabaseError({ code: "99999", message: "raw sql detail" }, "Fallback"),
      "Fallback"
    );
  });
});
