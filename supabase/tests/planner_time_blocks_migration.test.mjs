import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const MIGRATIONS_DIR = path.join(REPO_ROOT, "supabase", "migrations");
const TARGET_MIGRATION = "20261222112500_create_planner_time_blocks.sql";

const PG_BIN =
  process.env.PG_BIN_DIR ||
  (process.platform === "win32"
    ? "C:\\Program Files\\PostgreSQL\\18\\bin"
    : "/usr/lib/postgresql/18/bin");

const INITDB = path.join(PG_BIN, process.platform === "win32" ? "initdb.exe" : "initdb");
const POSTGRES = path.join(PG_BIN, process.platform === "win32" ? "postgres.exe" : "postgres");
const PSQL = path.join(PG_BIN, process.platform === "win32" ? "psql.exe" : "psql");

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      server.close(() => resolve(addr.port));
    });
    server.on("error", reject);
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let pgPort;
let dataDir;
let pgProc;

function runPsql(sql, { expectError = false } = {}) {
  try {
    const stdout = execFileSync(
      PSQL,
      [
        "-h",
        "127.0.0.1",
        "-p",
        String(pgPort),
        "-U",
        "postgres",
        "-d",
        "postgres",
        "-v",
        "ON_ERROR_STOP=1",
        "-qAt",
      ],
      {
        input: sql,
        encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe"],
      }
    );
    if (expectError) {
      throw new Error(`Expected SQL error, but succeeded with output: ${stdout}`);
    }
    return stdout.replace(/\r\n/g, "\n").trim();
  } catch (err) {
    if (expectError) {
      return `${err.stderr || ""}\n${err.message || ""}`;
    }
    throw new Error(
      `psql failed:\nSTDOUT: ${err.stdout || ""}\nSTDERR: ${err.stderr || ""}\nSQL:\n${sql}`
    );
  }
}

function runPsqlAsync(sql) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      PSQL,
      [
        "-h",
        "127.0.0.1",
        "-p",
        String(pgPort),
        "-U",
        "postgres",
        "-d",
        "postgres",
        "-v",
        "ON_ERROR_STOP=1",
        "-qAt",
      ],
      { stdio: ["pipe", "pipe", "pipe"] }
    );
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d.toString()));
    child.stderr.on("data", (d) => (stderr += d.toString()));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve(stdout.replace(/\r\n/g, "\n").trim());
      } else {
        reject(new Error(`psql async exited ${code}:\n${stderr}`));
      }
    });
    child.stdin.end(sql);
  });
}

function asUser(userId, sql) {
  return `
    BEGIN;
    SET LOCAL ROLE authenticated;
    SET LOCAL "request.jwt.claim.sub" = '${userId}';
    ${sql}
    COMMIT;
  `;
}

describe(`Planner Time Blocks Migration (${TARGET_MIGRATION})`, () => {
  before(async () => {
    assert.ok(fs.existsSync(POSTGRES), `postgres binary not found at ${POSTGRES}`);
    pgPort = await getFreePort();
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "mypilot-pg18-planner-"));

    execFileSync(
      INITDB,
      ["-D", dataDir, "-U", "postgres", "-A", "trust", "--encoding=UTF8", "--no-locale"],
      { stdio: "pipe" }
    );

    pgProc = spawn(
      POSTGRES,
      ["-D", dataDir, "-h", "127.0.0.1", "-p", String(pgPort), "-k", dataDir, "-c", "fsync=off"],
      { stdio: "ignore" }
    );

    let ready = false;
    for (let i = 0; i < 50; i++) {
      try {
        runPsql("SELECT 1;");
        ready = true;
        break;
      } catch {
        await sleep(100);
      }
    }
    assert.ok(ready, "Isolated PostgreSQL 18 instance failed to start");

    // Bootstrap minimal Supabase auth schema & roles
    runPsql(`
      CREATE EXTENSION IF NOT EXISTS pgcrypto;

      CREATE ROLE anon NOLOGIN;
      CREATE ROLE authenticated NOLOGIN;
      CREATE ROLE service_role NOLOGIN BYPASSRLS;

      GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

      CREATE SCHEMA IF NOT EXISTS auth;
      GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;

      CREATE TABLE auth.users (
        id uuid PRIMARY KEY,
        email text,
        raw_user_meta_data jsonb DEFAULT '{}'::jsonb,
        created_at timestamptz DEFAULT now()
      );

      CREATE OR REPLACE FUNCTION auth.uid()
      RETURNS uuid
      LANGUAGE sql
      STABLE
      AS $$
        SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
      $$;

      GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;
    `);

    // Apply all migrations in chronological order
    const migrationFiles = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    assert.ok(
      migrationFiles.includes(TARGET_MIGRATION),
      `Migration ${TARGET_MIGRATION} must exist`
    );

    for (const file of migrationFiles) {
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
      runPsql(sql);
    }

    // Seed test users
    runPsql(`
      INSERT INTO auth.users (id, email, raw_user_meta_data)
      VALUES
        ('${USER_A}', 'usera@example.com', '{"full_name":"User A"}'::jsonb),
        ('${USER_B}', 'userb@example.com', '{"full_name":"User B"}'::jsonb);
    `);
  });

  after(async () => {
    if (pgProc && !pgProc.killed) {
      pgProc.kill("SIGTERM");
      for (let i = 0; i < 30; i++) {
        if (pgProc.exitCode !== null) break;
        await sleep(100);
      }
      if (pgProc.exitCode === null) {
        pgProc.kill("SIGKILL");
      }
    }
    if (dataDir && fs.existsSync(dataDir)) {
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  });

  it("creates table structure, defaults, index, RLS, and SECURITY INVOKER trigger function with empty search_path", () => {
    // Verify columns and types
    const cols = runPsql(`
      SELECT column_name || ':' || data_type || ':' || is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'planner_time_blocks'
      ORDER BY ordinal_position;
    `).split("\n");

    assert.deepEqual(cols, [
      "id:uuid:NO",
      "user_id:uuid:NO",
      "title:text:NO",
      "block_date:date:NO",
      "start_minutes:smallint:NO",
      "end_minutes:smallint:NO",
      "category:text:NO",
      "notes:text:YES",
      "created_at:timestamp with time zone:NO",
      "updated_at:timestamp with time zone:NO",
    ]);

    // Verify index exists on (user_id, block_date, start_minutes)
    const idxDef = runPsql(`
      SELECT indexdef
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename = 'planner_time_blocks'
        AND indexname = 'planner_time_blocks_user_id_date_start_idx';
    `);
    assert.match(idxDef, /\(user_id, block_date, start_minutes\)/);

    // Verify RLS enabled
    const rlsEnabled = runPsql(`
      SELECT relrowsecurity
      FROM pg_class
      WHERE oid = 'public.planner_time_blocks'::regclass;
    `);
    assert.equal(rlsEnabled, "t");

    // Verify trigger function is SECURITY INVOKER with SET search_path = ''
    const fnMeta = runPsql(`
      SELECT prosecdef::text || '|' || array_to_string(proconfig, ',')
      FROM pg_proc
      WHERE oid = 'public.set_planner_time_blocks_updated_at()'::regprocedure;
    `);
    assert.equal(fnMeta, 'false|search_path=""');

    // Verify defaults (id, user_id, category = 'focus', created_at, updated_at)
    const inserted = runPsql(
      asUser(
        USER_A,
        `
        INSERT INTO public.planner_time_blocks (title, block_date, start_minutes, end_minutes)
        VALUES ('Deep Work', '2026-12-22', 540, 630)
        RETURNING user_id::text || '|' || category || '|' || (id IS NOT NULL)::text || '|' || (created_at IS NOT NULL)::text;
        `
      )
    );
    assert.equal(inserted, `${USER_A}|focus|true|true`);
  });

  it("enforces valid time ranges, midnight boundaries, and allows overlapping blocks", () => {
    // Valid midnight boundaries: 0..1 (00:00-00:01), 0..1440 (full day), 1439..1440 (23:59-24:00)
    const valid = runPsql(
      asUser(
        USER_A,
        `
        INSERT INTO public.planner_time_blocks (title, block_date, start_minutes, end_minutes, category)
        VALUES
          ('Midnight start', '2026-12-23', 0, 1, 'focus'),
          ('Full day block', '2026-12-23', 0, 1440, 'personal'),
          ('Last minute', '2026-12-23', 1439, 1440, 'task')
        RETURNING title;
        `
      )
    );
    assert.deepEqual(valid.split("\n"), [
      "Midnight start",
      "Full day block",
      "Last minute",
    ]);

    // Overlapping blocks on same date are permitted
    const overlapCount = runPsql(
      asUser(
        USER_A,
        `
        INSERT INTO public.planner_time_blocks (title, block_date, start_minutes, end_minutes)
        VALUES ('Overlap A', '2026-12-24', 600, 720),
               ('Overlap B', '2026-12-24', 660, 780);
        SELECT count(*) FROM public.planner_time_blocks WHERE block_date = '2026-12-24';
        `
      )
    );
    assert.equal(overlapCount, "2");

    // Invalid: start_minutes = end_minutes
    const eqErr = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.planner_time_blocks (title, block_date, start_minutes, end_minutes) VALUES ('Zero length', '2026-12-23', 600, 600);`
      ),
      { expectError: true }
    );
    assert.match(eqErr, /planner_time_blocks_time_range_valid/);

    // Invalid: end_minutes < start_minutes
    const revErr = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.planner_time_blocks (title, block_date, start_minutes, end_minutes) VALUES ('Reversed', '2026-12-23', 700, 600);`
      ),
      { expectError: true }
    );
    assert.match(revErr, /planner_time_blocks_time_range_valid/);

    // Invalid: start_minutes < 0
    const negStartErr = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.planner_time_blocks (title, block_date, start_minutes, end_minutes) VALUES ('Neg start', '2026-12-23', -1, 60);`
      ),
      { expectError: true }
    );
    assert.match(negStartErr, /planner_time_blocks_start_minutes_valid/);

    // Invalid: start_minutes = 1440
    const maxStartErr = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.planner_time_blocks (title, block_date, start_minutes, end_minutes) VALUES ('Start 1440', '2026-12-23', 1440, 1440);`
      ),
      { expectError: true }
    );
    assert.match(maxStartErr, /planner_time_blocks_(start_minutes|time_range)_valid/);

    // Invalid: end_minutes = 0
    const zeroEndErr = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.planner_time_blocks (title, block_date, start_minutes, end_minutes) VALUES ('End 0', '2026-12-23', 0, 0);`
      ),
      { expectError: true }
    );
    assert.match(zeroEndErr, /planner_time_blocks_(end_minutes|time_range)_valid/);

    // Invalid: end_minutes = 1441
    const overEndErr = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.planner_time_blocks (title, block_date, start_minutes, end_minutes) VALUES ('End 1441', '2026-12-23', 1400, 1441);`
      ),
      { expectError: true }
    );
    assert.match(overEndErr, /planner_time_blocks_end_minutes_valid/);
  });

  it("enforces title, notes, and category constraints", () => {
    // All 5 allowed categories succeed, max title (160) and max notes (2000) succeed
    const ok = runPsql(
      asUser(
        USER_A,
        `
        INSERT INTO public.planner_time_blocks (title, block_date, start_minutes, end_minutes, category, notes)
        VALUES
          (repeat('a', 160), '2026-12-25', 60, 120, 'focus', repeat('n', 2000)),
          ('Task block', '2026-12-25', 120, 180, 'task', NULL),
          ('Habit block', '2026-12-25', 180, 240, 'habit', ''),
          ('Learning block', '2026-12-25', 240, 300, 'learning', 'Read chapter 4'),
          ('Personal block', '2026-12-25', 300, 360, 'personal', NULL);
        SELECT count(*) FROM public.planner_time_blocks WHERE block_date = '2026-12-25';
        `
      )
    );
    assert.equal(ok, "5");

    // Empty title
    const emptyTitleErr = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.planner_time_blocks (title, block_date, start_minutes, end_minutes) VALUES ('', '2026-12-25', 60, 120);`
      ),
      { expectError: true }
    );
    assert.match(emptyTitleErr, /planner_time_blocks_title_valid/);

    // Untrimmed title
    const untrimmedTitleErr = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.planner_time_blocks (title, block_date, start_minutes, end_minutes) VALUES (' Deep Work ', '2026-12-25', 60, 120);`
      ),
      { expectError: true }
    );
    assert.match(untrimmedTitleErr, /planner_time_blocks_title_valid/);

    // Title > 160 chars
    const longTitleErr = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.planner_time_blocks (title, block_date, start_minutes, end_minutes) VALUES (repeat('a', 161), '2026-12-25', 60, 120);`
      ),
      { expectError: true }
    );
    assert.match(longTitleErr, /planner_time_blocks_title_valid/);

    // Notes > 2000 chars
    const longNotesErr = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.planner_time_blocks (title, block_date, start_minutes, end_minutes, notes) VALUES ('Too long notes', '2026-12-25', 60, 120, repeat('x', 2001));`
      ),
      { expectError: true }
    );
    assert.match(longNotesErr, /planner_time_blocks_notes_length/);

    // Invalid category
    const badCatErr = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.planner_time_blocks (title, block_date, start_minutes, end_minutes, category) VALUES ('Bad cat', '2026-12-25', 60, 120, 'meeting');`
      ),
      { expectError: true }
    );
    assert.match(badCatErr, /planner_time_blocks_category_valid/);
  });

  it("enforces user isolation via RLS and blocks anon / unauthenticated access", () => {
    const blockAId = runPsql(
      asUser(
        USER_A,
        `
        INSERT INTO public.planner_time_blocks (title, block_date, start_minutes, end_minutes)
        VALUES ('User A Private Block', '2026-12-26', 480, 540)
        RETURNING id;
        `
      )
    );

    // User B cannot SELECT User A's block
    const bSelect = runPsql(
      asUser(
        USER_B,
        `SELECT count(*) FROM public.planner_time_blocks WHERE id = '${blockAId}';`
      )
    );
    assert.equal(bSelect, "0");

    // User B cannot UPDATE User A's block (0 rows affected)
    const bUpdate = runPsql(
      asUser(
        USER_B,
        `
        WITH updated AS (
          UPDATE public.planner_time_blocks
          SET title = 'Hijacked'
          WHERE id = '${blockAId}'
          RETURNING id
        )
        SELECT count(*) FROM updated;
        `
      )
    );
    assert.equal(bUpdate, "0");

    // User B cannot DELETE User A's block (0 rows affected)
    const bDelete = runPsql(
      asUser(
        USER_B,
        `
        WITH deleted AS (
          DELETE FROM public.planner_time_blocks
          WHERE id = '${blockAId}'
          RETURNING id
        )
        SELECT count(*) FROM deleted;
        `
      )
    );
    assert.equal(bDelete, "0");

    // Verify User A's block is intact
    const aStillThere = runPsql(
      asUser(
        USER_A,
        `SELECT title FROM public.planner_time_blocks WHERE id = '${blockAId}';`
      )
    );
    assert.equal(aStillThere, "User A Private Block");

    // anon role has no access at all
    const anonSelectErr = runPsql(
      `
      BEGIN;
      SET LOCAL ROLE anon;
      SELECT * FROM public.planner_time_blocks;
      COMMIT;
      `,
      { expectError: true }
    );
    assert.match(anonSelectErr, /permission denied/i);

    // Authenticated without JWT sub (auth.uid() IS NULL) cannot insert
    const noUidInsertErr = runPsql(
      `
      BEGIN;
      SET LOCAL ROLE authenticated;
      INSERT INTO public.planner_time_blocks (title, block_date, start_minutes, end_minutes)
      VALUES ('No UID', '2026-12-26', 480, 540);
      COMMIT;
      `,
      { expectError: true }
    );
    assert.match(noUidInsertErr, /null value in column "user_id"|row-level security/i);
  });

  it("blocks writes to protected columns (id, user_id, created_at, updated_at)", () => {
    const blockId = runPsql(
      asUser(
        USER_A,
        `
        INSERT INTO public.planner_time_blocks (title, block_date, start_minutes, end_minutes)
        VALUES ('Protected Col Test', '2026-12-27', 540, 600)
        RETURNING id;
        `
      )
    );

    const insertUserIdErr = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.planner_time_blocks (user_id, title, block_date, start_minutes, end_minutes) VALUES ('${USER_B}', 'Spoof', '2026-12-27', 540, 600);`
      ),
      { expectError: true }
    );
    assert.match(insertUserIdErr, /permission denied/i);

    const insertIdErr = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.planner_time_blocks (id, title, block_date, start_minutes, end_minutes) VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Custom ID', '2026-12-27', 540, 600);`
      ),
      { expectError: true }
    );
    assert.match(insertIdErr, /permission denied/i);

    const updateUserIdErr = runPsql(
      asUser(
        USER_A,
        `UPDATE public.planner_time_blocks SET user_id = '${USER_B}' WHERE id = '${blockId}';`
      ),
      { expectError: true }
    );
    assert.match(updateUserIdErr, /permission denied/i);

    const updateCreatedAtErr = runPsql(
      asUser(
        USER_A,
        `UPDATE public.planner_time_blocks SET created_at = '2020-01-01T00:00:00Z' WHERE id = '${blockId}';`
      ),
      { expectError: true }
    );
    assert.match(updateCreatedAtErr, /permission denied/i);

    const updateUpdatedAtErr = runPsql(
      asUser(
        USER_A,
        `UPDATE public.planner_time_blocks SET updated_at = '2020-01-01T00:00:00Z' WHERE id = '${blockId}';`
      ),
      { expectError: true }
    );
    assert.match(updateUpdatedAtErr, /permission denied/i);
  });

  it("advances updated_at automatically on UPDATE via trigger and supports user DELETE", async () => {
    const initial = runPsql(
      asUser(
        USER_A,
        `
        INSERT INTO public.planner_time_blocks (title, block_date, start_minutes, end_minutes)
        VALUES ('Trigger Test', '2026-12-28', 600, 660)
        RETURNING id::text || '|' || updated_at::text;
        `
      )
    );
    const [blockId, initialUpdatedAt] = initial.split("|");

    await sleep(50);

    const afterUpdate = runPsql(
      asUser(
        USER_A,
        `
        UPDATE public.planner_time_blocks
        SET title = 'Trigger Test Updated', end_minutes = 720
        WHERE id = '${blockId}'
        RETURNING (updated_at > '${initialUpdatedAt}'::timestamptz)::text;
        `
      )
    );
    assert.equal(afterUpdate, "true");

    // Owner can delete their own block
    const deletedCount = runPsql(
      asUser(
        USER_A,
        `
        WITH deleted AS (
          DELETE FROM public.planner_time_blocks
          WHERE id = '${blockId}'
          RETURNING id
        )
        SELECT count(*) FROM deleted;
        `
      )
    );
    assert.equal(deletedCount, "1");
  });

  it("handles concurrent inserts safely without deadlocks or errors", async () => {
    const inserts = Array.from({ length: 10 }, (_, idx) =>
      runPsqlAsync(
        asUser(
          USER_A,
          `
          INSERT INTO public.planner_time_blocks (title, block_date, start_minutes, end_minutes, category)
          VALUES ('Concurrent Block ${idx}', '2026-12-29', ${540 + idx * 15}, ${600 + idx * 15}, 'focus')
          RETURNING id;
          `
        )
      )
    );

    const ids = await Promise.all(inserts);
    assert.equal(new Set(ids).size, 10);

    const total = runPsql(
      asUser(
        USER_A,
        `SELECT count(*) FROM public.planner_time_blocks WHERE block_date = '2026-12-29';`
      )
    );
    assert.equal(total, "10");
  });
});
