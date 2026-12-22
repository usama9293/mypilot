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
  createTimeBlockSchema,
  deleteTimeBlockSchema,
  extractCalendarFieldErrors,
  isTimeBlockCategory,
  MAX_TIME_BLOCK_NOTES_LENGTH,
  MAX_TIME_BLOCK_TITLE_LENGTH,
  TIME_BLOCK_CATEGORIES,
  updateTimeBlockSchema,
} = await import("@/lib/validations/calendar");

const {
  executeCreateTimeBlock,
  executeDeleteTimeBlock,
  executeUpdateTimeBlock,
} = await import("@/lib/calendar/time-block-actions");

const VALID_UUID = "11111111-1111-4111-8111-111111111111";
const AUTH_USER_ID = "22222222-2222-4222-8222-222222222222";

function makeBaseCreateInput(overrides = {}) {
  return {
    title: "Deep Work",
    block_date: "2026-12-22",
    start_minutes: 540,
    end_minutes: 630,
    category: "focus",
    notes: "Finish Phase 2 backend",
    ...overrides,
  };
}

function makeDeps(overrides = {}) {
  let revalidatedCount = 0;
  const calls = {
    insert: [],
    update: [],
    delete: [],
  };

  const deps = {
    authenticate: async () => ({ userId: AUTH_USER_ID }),
    insertTimeBlock: async (userId, payload) => {
      calls.insert.push({ userId, payload });
      return { id: VALID_UUID };
    },
    updateTimeBlock: async (userId, id, payload) => {
      calls.update.push({ userId, id, payload });
      return { id };
    },
    deleteTimeBlock: async (userId, id) => {
      calls.delete.push({ userId, id });
      return { id };
    },
    revalidateCalendar: () => {
      revalidatedCount += 1;
    },
    ...overrides,
  };

  return {
    deps,
    calls,
    getRevalidatedCount: () => revalidatedCount,
  };
}

describe("Time block Zod validation schemas", () => {
  it("validates and trims titles and enforces 1..160 length bounds", () => {
    const trimmed = createTimeBlockSchema.safeParse(
      makeBaseCreateInput({ title: "  Morning Study  " })
    );
    assert.equal(trimmed.success, true);
    assert.equal(trimmed.data.title, "Morning Study");

    const maxLen = createTimeBlockSchema.safeParse(
      makeBaseCreateInput({ title: "a".repeat(MAX_TIME_BLOCK_TITLE_LENGTH) })
    );
    assert.equal(maxLen.success, true);

    const empty = createTimeBlockSchema.safeParse(
      makeBaseCreateInput({ title: "   " })
    );
    assert.equal(empty.success, false);
    assert.ok(extractCalendarFieldErrors(empty.error.issues).title);

    const tooLong = createTimeBlockSchema.safeParse(
      makeBaseCreateInput({
        title: "a".repeat(MAX_TIME_BLOCK_TITLE_LENGTH + 1),
      })
    );
    assert.equal(tooLong.success, false);
    assert.ok(extractCalendarFieldErrors(tooLong.error.issues).title);
  });

  it("validates strict YYYY-MM-DD calendar dates including leap years", () => {
    assert.equal(
      createTimeBlockSchema.safeParse(
        makeBaseCreateInput({ block_date: "2024-02-29" })
      ).success,
      true
    );
    assert.equal(
      createTimeBlockSchema.safeParse(
        makeBaseCreateInput({ block_date: "2026-02-29" })
      ).success,
      false
    );
    assert.equal(
      createTimeBlockSchema.safeParse(
        makeBaseCreateInput({ block_date: "2026-04-31" })
      ).success,
      false
    );
    assert.equal(
      createTimeBlockSchema.safeParse(
        makeBaseCreateInput({ block_date: "2026-12-22T09:00:00Z" })
      ).success,
      false
    );
  });

  it("accepts midnight boundary values and rejects invalid start/end ranges", () => {
    // 00:00-00:01, 00:00-24:00, 23:59-24:00 (including stringified form values)
    assert.equal(
      createTimeBlockSchema.safeParse(
        makeBaseCreateInput({ start_minutes: 0, end_minutes: 1 })
      ).success,
      true
    );
    assert.equal(
      createTimeBlockSchema.safeParse(
        makeBaseCreateInput({ start_minutes: "0", end_minutes: "1440" })
      ).success,
      true
    );
    assert.equal(
      createTimeBlockSchema.safeParse(
        makeBaseCreateInput({ start_minutes: 1439, end_minutes: 1440 })
      ).success,
      true
    );

    // Invalid ranges
    const invalidPairs = [
      [600, 600], // equal
      [700, 600], // reversed
      [-1, 60], // negative start
      [1440, 1440], // start too high
      [0, 0], // end too low
      [1400, 1441], // end too high
      [540.5, 600], // float
      ["", "600"], // blank
      ["abc", "600"], // non-numeric
    ];

    for (const [start_minutes, end_minutes] of invalidPairs) {
      const res = createTimeBlockSchema.safeParse(
        makeBaseCreateInput({ start_minutes, end_minutes })
      );
      assert.equal(
        res.success,
        false,
        `Expected invalid range for ${start_minutes}..${end_minutes}`
      );
    }
  });

  it("validates categories, default category, and notes normalization/bounds", () => {
    for (const category of TIME_BLOCK_CATEGORIES) {
      assert.equal(isTimeBlockCategory(category), true);
      assert.equal(
        createTimeBlockSchema.safeParse(makeBaseCreateInput({ category }))
          .success,
        true
      );
    }
    assert.equal(isTimeBlockCategory("meeting"), false);

    // Category defaults to "focus" when omitted on create
    const withoutCategory = createTimeBlockSchema.safeParse({
      title: "Focus block",
      block_date: "2026-12-22",
      start_minutes: 540,
      end_minutes: 600,
    });
    assert.equal(withoutCategory.success, true);
    assert.equal(withoutCategory.data.category, "focus");
    assert.equal(withoutCategory.data.notes, null);

    // Invalid category rejected
    assert.equal(
      createTimeBlockSchema.safeParse(
        makeBaseCreateInput({ category: "meeting" })
      ).success,
      false
    );

    // Blank notes normalized to null
    const blankNotes = createTimeBlockSchema.safeParse(
      makeBaseCreateInput({ notes: "   \n\t  " })
    );
    assert.equal(blankNotes.success, true);
    assert.equal(blankNotes.data.notes, null);

    // Max notes length passes; +1 fails
    assert.equal(
      createTimeBlockSchema.safeParse(
        makeBaseCreateInput({ notes: "x".repeat(MAX_TIME_BLOCK_NOTES_LENGTH) })
      ).success,
      true
    );
    assert.equal(
      createTimeBlockSchema.safeParse(
        makeBaseCreateInput({
          notes: "x".repeat(MAX_TIME_BLOCK_NOTES_LENGTH + 1),
        })
      ).success,
      false
    );
  });

  it("strictly rejects unknown fields and validates UUIDs", () => {
    const withUserId = createTimeBlockSchema.safeParse(
      makeBaseCreateInput({ user_id: AUTH_USER_ID })
    );
    assert.equal(withUserId.success, false);

    const withExtraOnUpdate = updateTimeBlockSchema.safeParse({
      id: VALID_UUID,
      ...makeBaseCreateInput(),
      updated_at: "2026-12-22T00:00:00Z",
    });
    assert.equal(withExtraOnUpdate.success, false);

    const withExtraOnDelete = deleteTimeBlockSchema.safeParse({
      id: VALID_UUID,
      user_id: AUTH_USER_ID,
    });
    assert.equal(withExtraOnDelete.success, false);

    assert.equal(
      updateTimeBlockSchema.safeParse({
        id: "not-a-uuid",
        ...makeBaseCreateInput(),
      }).success,
      false
    );
    assert.equal(
      deleteTimeBlockSchema.safeParse({ id: "not-a-uuid" }).success,
      false
    );
  });
});

describe("Time block server action execution", () => {
  it("rejects unauthenticated requests without calling database or revalidating", async () => {
    const unauth = makeDeps({ authenticate: async () => null });

    const createRes = await executeCreateTimeBlock(
      makeBaseCreateInput(),
      unauth.deps
    );
    assert.equal(createRes.status, "error");
    assert.match(createRes.message, /signed in/i);

    const updateRes = await executeUpdateTimeBlock(
      { id: VALID_UUID, ...makeBaseCreateInput() },
      unauth.deps
    );
    assert.equal(updateRes.status, "error");
    assert.match(updateRes.message, /signed in/i);

    const deleteRes = await executeDeleteTimeBlock(
      { id: VALID_UUID },
      unauth.deps
    );
    assert.equal(deleteRes.status, "error");
    assert.match(deleteRes.message, /signed in/i);

    assert.equal(unauth.calls.insert.length, 0);
    assert.equal(unauth.calls.update.length, 0);
    assert.equal(unauth.calls.delete.length, 0);
    assert.equal(unauth.getRevalidatedCount(), 0);

    // Authentication exception is also caught safely
    const throwingAuth = makeDeps({
      authenticate: async () => {
        throw new Error("Auth service unavailable");
      },
    });
    const res = await executeCreateTimeBlock(
      makeBaseCreateInput(),
      throwingAuth.deps
    );
    assert.equal(res.status, "error");
    assert.match(res.message, /signed in/i);
  });

  it("creates, updates, and deletes time blocks with permitted columns, user scoping, and revalidation", async () => {
    const ctx = makeDeps();

    // Create
    const created = await executeCreateTimeBlock(
      makeBaseCreateInput({ title: "  Write tests  ", notes: "   " }),
      ctx.deps
    );
    assert.equal(created.status, "success");
    assert.equal(created.timeBlockId, VALID_UUID);
    assert.equal(ctx.calls.insert.length, 1);
    assert.equal(ctx.calls.insert[0].userId, AUTH_USER_ID);
    assert.deepEqual(ctx.calls.insert[0].payload, {
      title: "Write tests",
      block_date: "2026-12-22",
      start_minutes: 540,
      end_minutes: 630,
      category: "focus",
      notes: null,
    });

    // Update
    const updated = await executeUpdateTimeBlock(
      {
        id: VALID_UUID,
        ...makeBaseCreateInput({
          title: "Updated Block",
          category: "learning",
          start_minutes: 600,
          end_minutes: 720,
        }),
      },
      ctx.deps
    );
    assert.equal(updated.status, "success");
    assert.equal(updated.timeBlockId, VALID_UUID);
    assert.equal(ctx.calls.update.length, 1);
    assert.equal(ctx.calls.update[0].userId, AUTH_USER_ID);
    assert.equal(ctx.calls.update[0].id, VALID_UUID);
    assert.equal(ctx.calls.update[0].payload.category, "learning");

    // Delete
    const deleted = await executeDeleteTimeBlock({ id: VALID_UUID }, ctx.deps);
    assert.equal(deleted.status, "success");
    assert.equal(deleted.timeBlockId, VALID_UUID);
    assert.equal(ctx.calls.delete.length, 1);
    assert.equal(ctx.calls.delete[0].userId, AUTH_USER_ID);
    assert.equal(ctx.calls.delete[0].id, VALID_UUID);

    assert.equal(ctx.getRevalidatedCount(), 3);
  });

  it("handles ownership / not-found results safely on update and delete", async () => {
    const ctx = makeDeps({
      updateTimeBlock: async () => ({ notFound: true }),
      deleteTimeBlock: async () => ({ notFound: true }),
    });

    const updateRes = await executeUpdateTimeBlock(
      { id: VALID_UUID, ...makeBaseCreateInput() },
      ctx.deps
    );
    assert.equal(updateRes.status, "error");
    assert.match(updateRes.message, /not found|permission/i);

    const deleteRes = await executeDeleteTimeBlock(
      { id: VALID_UUID },
      ctx.deps
    );
    assert.equal(deleteRes.status, "error");
    assert.match(deleteRes.message, /not found|permission/i);
    assert.equal(ctx.getRevalidatedCount(), 0);
  });

  it("handles database errors without leaking internal details", async () => {
    const ctx = makeDeps({
      insertTimeBlock: async () => ({
        error: { message: "relation public.planner_time_blocks constraint xyz" },
      }),
      updateTimeBlock: async () => {
        throw new Error("ECONNREFUSED 127.0.0.1:54322");
      },
      deleteTimeBlock: async () => ({
        error: { code: "42501", message: "permission denied for table" },
      }),
    });

    const cRes = await executeCreateTimeBlock(makeBaseCreateInput(), ctx.deps);
    assert.equal(cRes.status, "error");
    assert.doesNotMatch(cRes.message, /planner_time_blocks|constraint/i);

    const uRes = await executeUpdateTimeBlock(
      { id: VALID_UUID, ...makeBaseCreateInput() },
      ctx.deps
    );
    assert.equal(uRes.status, "error");
    assert.doesNotMatch(uRes.message, /ECONNREFUSED|54322/i);

    const dRes = await executeDeleteTimeBlock({ id: VALID_UUID }, ctx.deps);
    assert.equal(dRes.status, "error");
    assert.doesNotMatch(dRes.message, /42501|permission denied/i);

    assert.equal(ctx.getRevalidatedCount(), 0);
  });
});
