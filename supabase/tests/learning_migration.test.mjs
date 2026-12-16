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
    throw new Error(`psql failed:\nSTDOUT: ${err.stdout || ""}\nSTDERR: ${err.stderr || ""}\nSQL:\n${sql}`);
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
        resolve(stdout.trim());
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

describe("Learning Step 1A Migration (20261216093000_create_learning.sql)", () => {
  before(async () => {
    assert.ok(fs.existsSync(POSTGRES), `postgres binary not found at ${POSTGRES}`);
    pgPort = await getFreePort();
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "mypilot-pg18-learning-"));

    execFileSync(INITDB, ["-D", dataDir, "-U", "postgres", "-A", "trust", "--encoding=UTF8", "--no-locale"], {
      stdio: "pipe",
    });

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

    // Apply all migrations in chronological order to confirm compatibility
    const migrationFiles = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    assert.ok(
      migrationFiles.includes("20261216093000_create_learning.sql"),
      "Learning migration file must exist"
    );

    for (const file of migrationFiles) {
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
      runPsql(sql);
    }

    // Seed two test users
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
      await sleep(300);
    }
    if (dataDir && fs.existsSync(dataDir)) {
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  });

  it("creates expected tables, indexes, and defaults", () => {
    const indexes = runPsql(`
      SELECT indexname
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename IN ('learning_items', 'learning_sessions')
      ORDER BY indexname;
    `).split("\n");

    assert.ok(indexes.includes("learning_items_user_id_status_sort_idx"));
    assert.ok(indexes.includes("learning_items_user_id_target_date_idx"));
    assert.ok(indexes.includes("learning_sessions_user_id_item_date_idx"));
    assert.ok(indexes.includes("learning_sessions_item_owner_idx"));

    const row = runPsql(
      asUser(
        USER_A,
        `
        INSERT INTO public.learning_items (title, item_type)
        VALUES ('PostgreSQL Internals', 'book')
        RETURNING user_id, status, unit_label, completed_units, sort_order;
      `
      )
    );
    const lines = row.split("\n");
    assert.equal(lines[lines.length - 1], `${USER_A}|planned|lessons|0|0`);
  });

  it("enforces constraints on learning_items and learning_sessions", () => {
    // Untrimmed title rejected
    const errUntrimmed = runPsql(
      asUser(USER_A, `INSERT INTO public.learning_items (title, item_type) VALUES ('  Leading space', 'course');`),
      { expectError: true }
    );
    assert.match(errUntrimmed, /learning_items_title_valid/);

    // Empty title rejected
    const errEmpty = runPsql(
      asUser(USER_A, `INSERT INTO public.learning_items (title, item_type) VALUES ('', 'course');`),
      { expectError: true }
    );
    assert.match(errEmpty, /learning_items_title_valid/);

    // Invalid item_type rejected
    const errType = runPsql(
      asUser(USER_A, `INSERT INTO public.learning_items (title, item_type) VALUES ('Test', 'podcast');`),
      { expectError: true }
    );
    assert.match(errType, /learning_items_type_valid/);

    // Invalid status rejected
    const errStatus = runPsql(
      asUser(USER_A, `INSERT INTO public.learning_items (title, item_type, status) VALUES ('Test', 'skill', 'dropped');`),
      { expectError: true }
    );
    assert.match(errStatus, /learning_items_status_valid/);

    // Non-positive total_units rejected
    const errTotal = runPsql(
      asUser(USER_A, `INSERT INTO public.learning_items (title, item_type, total_units) VALUES ('Test', 'book', 0);`),
      { expectError: true }
    );
    assert.match(errTotal, /learning_items_total_units_valid/);

    // Negative and over-limit completed_units rejected
    const errCompletedNeg = runPsql(
      asUser(USER_A, `INSERT INTO public.learning_items (title, item_type, completed_units) VALUES ('Test', 'book', -1);`),
      { expectError: true }
    );
    assert.match(errCompletedNeg, /learning_items_completed_units_valid/);

    const errCompletedOver = runPsql(
      asUser(USER_A, `INSERT INTO public.learning_items (title, item_type, completed_units) VALUES ('Test', 'book', 10000001);`),
      { expectError: true }
    );
    assert.match(errCompletedOver, /learning_items_completed_units_valid/);

    // Title length boundary (200 accepted, 201 rejected)
    const title200 = "a".repeat(200);
    const title201 = "a".repeat(201);
    runPsql(
      asUser(USER_A, `INSERT INTO public.learning_items (title, item_type) VALUES ('${title200}', 'course');`)
    );
    const errTitle201 = runPsql(
      asUser(USER_A, `INSERT INTO public.learning_items (title, item_type) VALUES ('${title201}', 'course');`),
      { expectError: true }
    );
    assert.match(errTitle201, /learning_items_title_valid/);

    // unit_label length & trim boundaries (40 accepted, 41 / empty / untrimmed rejected)
    const label40 = "u".repeat(40);
    const label41 = "u".repeat(41);
    runPsql(
      asUser(USER_A, `INSERT INTO public.learning_items (title, item_type, unit_label) VALUES ('Label 40', 'course', '${label40}');`)
    );
    for (const badLabel of ["", "  lessons", label41]) {
      const errLabel = runPsql(
        asUser(USER_A, `INSERT INTO public.learning_items (title, item_type, unit_label) VALUES ('Bad Label', 'course', '${badLabel}');`),
        { expectError: true }
      );
      assert.match(errLabel, /learning_items_unit_label_valid/);
    }

    // Item notes length boundary (5000 accepted, 5001 rejected)
    const itemNotes5000 = "n".repeat(5000);
    const itemNotes5001 = "n".repeat(5001);
    runPsql(
      asUser(USER_A, `INSERT INTO public.learning_items (title, item_type, notes) VALUES ('Notes 5000', 'book', '${itemNotes5000}');`)
    );
    const errItemNotes = runPsql(
      asUser(USER_A, `INSERT INTO public.learning_items (title, item_type, notes) VALUES ('Notes 5001', 'book', '${itemNotes5001}');`),
      { expectError: true }
    );
    assert.match(errItemNotes, /learning_items_notes_length/);

    // Unsafe resource_url rejected (javascript:, data:, ftp:, whitespace, >2048 chars)
    const longUrl = `https://example.com/${"x".repeat(2040)}`;
    for (const badUrl of [
      "javascript:alert(1)",
      "data:text/html,<h1>x</h1>",
      "ftp://example.com/file",
      "https://example.com/has space",
      " https://example.com",
      longUrl,
    ]) {
      const errUrl = runPsql(
        asUser(USER_A, `INSERT INTO public.learning_items (title, item_type, resource_url) VALUES ('Test', 'course', '${badUrl}');`),
        { expectError: true }
      );
      assert.match(errUrl, /learning_items_resource_url_valid/);
    }

    // Valid HTTP and HTTPS resource_url accepted (including 2048-char boundary)
    const exact2048Url = `http://example.com/${"p".repeat(2048 - "http://example.com/".length)}`;
    runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.learning_items (title, item_type, resource_url) VALUES ('HTTP URL Course', 'course', '${exact2048Url}');`
      )
    );

    const validItemId = runPsql(
      asUser(
        USER_A,
        `
        INSERT INTO public.learning_items (title, item_type, resource_url)
        VALUES ('Valid URL Course', 'course', 'https://www.postgresql.org/docs/18/')
        RETURNING id;
      `
      )
    ).split("\n").pop();
    assert.match(validItemId, /^[0-9a-f-]{36}$/);

    // Session minutes bounds (0 and 1441 rejected, 1440 accepted)
    const errMin0 = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes) VALUES ('${validItemId}', '2026-12-16', 0);`
      ),
      { expectError: true }
    );
    assert.match(errMin0, /learning_sessions_minutes_valid/);

    const errMin1441 = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes) VALUES ('${validItemId}', '2026-12-16', 1441);`
      ),
      { expectError: true }
    );
    assert.match(errMin1441, /learning_sessions_minutes_valid/);

    runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed) VALUES ('${validItemId}', '2026-12-16', 1440, 0);`
      )
    );

    // Session units_completed bounds (-2 and 100001 rejected, 100000 accepted)
    const errNegUnits = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed) VALUES ('${validItemId}', '2026-12-16', 30, -2);`
      ),
      { expectError: true }
    );
    assert.match(errNegUnits, /learning_sessions_units_completed_valid/);

    const errMaxUnits = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed) VALUES ('${validItemId}', '2026-12-16', 30, 100001);`
      ),
      { expectError: true }
    );
    assert.match(errMaxUnits, /learning_sessions_units_completed_valid/);

    runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed) VALUES ('${validItemId}', '2026-12-16', 30, 100000);`
      )
    );

    // Session notes length boundary (2000 accepted, 2001 rejected)
    const sessNotes2000 = "s".repeat(2000);
    const sessNotes2001 = "s".repeat(2001);
    runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, notes) VALUES ('${validItemId}', '2026-12-16', 15, '${sessNotes2000}');`
      )
    );
    const errSessNotes = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, notes) VALUES ('${validItemId}', '2026-12-16', 15, '${sessNotes2001}');`
      ),
      { expectError: true }
    );
    assert.match(errSessNotes, /learning_sessions_notes_length/);

    // Session delta pushing completed_units past 10,000,000 raises clean check_violation (not int4 overflow)
    const maxItemId = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.learning_items (title, item_type, completed_units) VALUES ('Max Units Item', 'other', 10000000) RETURNING id;`
      )
    ).split("\n").pop();
    const errDeltaOverflow = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed) VALUES ('${maxItemId}', '2026-12-16', 10, 1);`
      ),
      { expectError: true }
    );
    assert.match(errDeltaOverflow, /learning_items_completed_units_valid/);
  });

  it("enforces RLS isolation and rejects cross-user session insertion", () => {
    const itemA = runPsql(
      asUser(
        USER_A,
        `
        INSERT INTO public.learning_items (title, item_type, completed_units)
        VALUES ('User A Private Course', 'course', 4)
        RETURNING id;
      `
      )
    ).split("\n").pop();

    // User B cannot see User A's item
    const countSeenByB = runPsql(
      asUser(USER_B, `SELECT count(*) FROM public.learning_items WHERE id = '${itemA}';`)
    ).split("\n").pop();
    assert.equal(countSeenByB, "0");

    // User B cannot update User A's item (0 rows updated)
    const updatedByB = runPsql(
      asUser(USER_B, `UPDATE public.learning_items SET title = 'Hacked' WHERE id = '${itemA}' RETURNING id;`)
    ).split("\n").filter((l) => /^[0-9a-f-]{36}$/.test(l));
    assert.equal(updatedByB.length, 0);

    // User B cannot delete User A's item (0 rows deleted)
    const deletedByB = runPsql(
      asUser(USER_B, `DELETE FROM public.learning_items WHERE id = '${itemA}' RETURNING id;`)
    ).split("\n").filter((l) => /^[0-9a-f-]{36}$/.test(l));
    assert.equal(deletedByB.length, 0);

    // User B cannot insert a session referencing User A's item (composite FK rejects)
    const crossInsertErr = runPsql(
      asUser(
        USER_B,
        `
        INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed)
        VALUES ('${itemA}', '2026-12-16', 45, 10);
      `
      ),
      { expectError: true }
    );
    assert.match(crossInsertErr, /learning_sessions_item_owner_fkey/);

    // Verify User A's completed_units was NOT modified by User B's failed attempt
    const unitsA = runPsql(
      asUser(USER_A, `SELECT completed_units FROM public.learning_items WHERE id = '${itemA}';`)
    ).split("\n").pop();
    assert.equal(unitsA, "4");

    // Direct learning_sessions RLS isolation: User A logs a session, User B cannot SELECT, UPDATE, or DELETE it
    const sessionA = runPsql(
      asUser(
        USER_A,
        `
        INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed, notes)
        VALUES ('${itemA}', '2026-12-16', 40, 2, 'User A private notes')
        RETURNING id;
      `
      )
    ).split("\n").pop();

    const sessionSeenByB = runPsql(
      asUser(USER_B, `SELECT count(*) FROM public.learning_sessions WHERE id = '${sessionA}';`)
    ).split("\n").pop();
    assert.equal(sessionSeenByB, "0");

    const sessionUpdatedByB = runPsql(
      asUser(USER_B, `UPDATE public.learning_sessions SET units_completed = 99, notes = 'Hacked' WHERE id = '${sessionA}' RETURNING id;`)
    ).split("\n").filter((l) => /^[0-9a-f-]{36}$/.test(l));
    assert.equal(sessionUpdatedByB.length, 0);

    const sessionDeletedByB = runPsql(
      asUser(USER_B, `DELETE FROM public.learning_sessions WHERE id = '${sessionA}' RETURNING id;`)
    ).split("\n").filter((l) => /^[0-9a-f-]{36}$/.test(l));
    assert.equal(sessionDeletedByB.length, 0);

    // Confirm User A's session and item completed_units (4 + 2 = 6) remain untouched
    const intactA = runPsql(
      asUser(
        USER_A,
        `SELECT li.completed_units, ls.units_completed, ls.notes FROM public.learning_items li JOIN public.learning_sessions ls ON ls.learning_item_id = li.id WHERE ls.id = '${sessionA}';`
      )
    ).split("\n").pop();
    assert.equal(intactA, "6|2|User A private notes");
  });

  it("enforces least-privilege column grants and immutability triggers", () => {
    const itemA = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.learning_items (title, item_type) VALUES ('Grant Test', 'skill') RETURNING id;`
      )
    ).split("\n").pop();

    const itemA2 = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.learning_items (title, item_type) VALUES ('Grant Test 2', 'skill') RETURNING id;`
      )
    ).split("\n").pop();

    const sessionA = runPsql(
      asUser(
        USER_A,
        `
        INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed)
        VALUES ('${itemA}', '2026-12-16', 30, 1)
        RETURNING id;
      `
      )
    ).split("\n").pop();

    // authenticated cannot INSERT user_id or id or created_at
    for (const colSql of [
      `INSERT INTO public.learning_items (user_id, title, item_type) VALUES ('${USER_B}', 'Spoof', 'other');`,
      `INSERT INTO public.learning_items (id, title, item_type) VALUES (gen_random_uuid(), 'Spoof', 'other');`,
      `INSERT INTO public.learning_sessions (user_id, learning_item_id, session_date, minutes) VALUES ('${USER_B}', '${itemA}', '2026-12-16', 10);`,
    ]) {
      const err = runPsql(asUser(USER_A, colSql), { expectError: true });
      assert.match(err, /permission denied/i);
    }

    // authenticated cannot UPDATE user_id, created_at, updated_at, or learning_item_id
    for (const updSql of [
      `UPDATE public.learning_items SET user_id = '${USER_B}' WHERE id = '${itemA}';`,
      `UPDATE public.learning_items SET created_at = now() WHERE id = '${itemA}';`,
      `UPDATE public.learning_items SET updated_at = now() WHERE id = '${itemA}';`,
      `UPDATE public.learning_sessions SET learning_item_id = '${itemA2}' WHERE id = '${sessionA}';`,
      `UPDATE public.learning_sessions SET user_id = '${USER_B}' WHERE id = '${sessionA}';`,
      `UPDATE public.learning_sessions SET updated_at = now() WHERE id = '${sessionA}';`,
    ]) {
      const err = runPsql(asUser(USER_A, updSql), { expectError: true });
      assert.match(err, /permission denied/i);
    }

    // anon has zero privileges
    const anonErr = runPsql(
      `BEGIN; SET LOCAL ROLE anon; SELECT * FROM public.learning_items; COMMIT;`,
      { expectError: true }
    );
    assert.match(anonErr, /permission denied/i);

    // Even privileged role cannot change learning_item_id or user_id due to defense-in-depth triggers
    const trigItemOwner = runPsql(
      `UPDATE public.learning_items SET user_id = '${USER_B}' WHERE id = '${itemA}';`,
      { expectError: true }
    );
    assert.match(trigItemOwner, /Learning item ownership cannot be changed/);

    const trigSessionItem = runPsql(
      `UPDATE public.learning_sessions SET learning_item_id = '${itemA2}' WHERE id = '${sessionA}';`,
      { expectError: true }
    );
    assert.match(trigSessionItem, /learning_item_id cannot be changed/);

    // Trigger functions are not directly executable by authenticated
    const fnErr = runPsql(
      asUser(USER_A, `SELECT has_function_privilege('authenticated', 'public.sync_learning_item_progress()', 'EXECUTE');`)
    ).split("\n").pop();
    assert.equal(fnErr, "f");
  });

  it("synchronizes completed_units on INSERT, UPDATE, DELETE while preserving initial progress and clamping at 0", () => {
    // 1. Start with manual initial progress = 5
    const itemId = runPsql(
      asUser(
        USER_A,
        `
        INSERT INTO public.learning_items (title, item_type, unit_label, total_units, completed_units)
        VALUES ('Designing Data-Intensive Applications', 'book', 'chapters', 12, 5)
        RETURNING id;
      `
      )
    ).split("\n").pop();

    // 2. Insert session (+3) -> 8
    const s1 = runPsql(
      asUser(
        USER_A,
        `
        INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed, notes)
        VALUES ('${itemId}', '2026-12-15', 60, 3, 'Read chapters 6-8')
        RETURNING id;
      `
      )
    ).split("\n").pop();

    let units = runPsql(asUser(USER_A, `SELECT completed_units FROM public.learning_items WHERE id = '${itemId}';`)).split("\n").pop();
    assert.equal(units, "8");

    // 3. Insert session (+0) -> stays 8
    runPsql(
      asUser(
        USER_A,
        `
        INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed)
        VALUES ('${itemId}', '2026-12-16', 25, 0);
      `
      )
    );
    units = runPsql(asUser(USER_A, `SELECT completed_units FROM public.learning_items WHERE id = '${itemId}';`)).split("\n").pop();
    assert.equal(units, "8");

    // 4. Update session units_completed 3 -> 6 (+3 delta) -> 11
    runPsql(
      asUser(USER_A, `UPDATE public.learning_sessions SET units_completed = 6 WHERE id = '${s1}';`)
    );
    units = runPsql(asUser(USER_A, `SELECT completed_units FROM public.learning_items WHERE id = '${itemId}';`)).split("\n").pop();
    assert.equal(units, "11");

    // 5. Update session units_completed 6 -> 2 (-4 delta) -> 7
    runPsql(
      asUser(USER_A, `UPDATE public.learning_sessions SET units_completed = 2 WHERE id = '${s1}';`)
    );
    units = runPsql(asUser(USER_A, `SELECT completed_units FROM public.learning_items WHERE id = '${itemId}';`)).split("\n").pop();
    assert.equal(units, "7");

    // 6. Failed session INSERT rolls back progress atomically
    const failErr = runPsql(
      asUser(
        USER_A,
        `
        INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed)
        VALUES ('${itemId}', '2026-12-16', 2000, 10);
      `
      ),
      { expectError: true }
    );
    assert.match(failErr, /learning_sessions_minutes_valid/);
    units = runPsql(asUser(USER_A, `SELECT completed_units FROM public.learning_items WHERE id = '${itemId}';`)).split("\n").pop();
    assert.equal(units, "7");

    // 7. Manual adjustment down to 1, then DELETE session with units_completed = 2 -> clamps at 0 (never negative)
    runPsql(
      asUser(USER_A, `UPDATE public.learning_items SET completed_units = 1 WHERE id = '${itemId}';`)
    );
    runPsql(
      asUser(USER_A, `DELETE FROM public.learning_sessions WHERE id = '${s1}';`)
    );
    units = runPsql(asUser(USER_A, `SELECT completed_units FROM public.learning_items WHERE id = '${itemId}';`)).split("\n").pop();
    assert.equal(units, "0");
  });

  it("handles concurrent session inserts, updates, deletes, manual edits, and zero-unit multi-statement races without deadlocks or lost updates", async () => {
    // 1. 3-way concurrent session INSERTs
    const itemId = runPsql(
      asUser(
        USER_A,
        `
        INSERT INTO public.learning_items (title, item_type, completed_units)
        VALUES ('Concurrency Course', 'course', 10)
        RETURNING id;
      `
      )
    ).split("\n").pop();

    const t1 = runPsqlAsync(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SET LOCAL "request.jwt.claim.sub" = '${USER_A}';
      INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed)
      VALUES ('${itemId}', '2026-12-16', 30, 4);
      SELECT pg_sleep(0.35);
      COMMIT;
    `);

    await sleep(80);

    const t2 = runPsqlAsync(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SET LOCAL "request.jwt.claim.sub" = '${USER_A}';
      INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed)
      VALUES ('${itemId}', '2026-12-16', 45, 6);
      COMMIT;
    `);

    const t3 = runPsqlAsync(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SET LOCAL "request.jwt.claim.sub" = '${USER_A}';
      INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed)
      VALUES ('${itemId}', '2026-12-16', 20, 5);
      COMMIT;
    `);

    await Promise.all([t1, t2, t3]);

    let finalUnits = runPsql(
      asUser(USER_A, `SELECT completed_units FROM public.learning_items WHERE id = '${itemId}';`)
    ).split("\n").pop();
    assert.equal(finalUnits, "25"); // 10 + 4 + 6 + 5

    // 2. Regression test: multi-statement transactions mixing zero-unit (FOR KEY SHARE) and positive-unit (FOR NO KEY UPDATE)
    // Under FOR UPDATE this deadlocks (40P01); under FOR NO KEY UPDATE both succeed cleanly.
    const z1 = runPsqlAsync(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SET LOCAL "request.jwt.claim.sub" = '${USER_A}';
      INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed)
      VALUES ('${itemId}', '2026-12-16', 15, 0);
      SELECT pg_sleep(0.25);
      INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed)
      VALUES ('${itemId}', '2026-12-16', 20, 3);
      COMMIT;
    `);

    const z2 = runPsqlAsync(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SET LOCAL "request.jwt.claim.sub" = '${USER_A}';
      INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed)
      VALUES ('${itemId}', '2026-12-16', 15, 0);
      SELECT pg_sleep(0.25);
      INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed)
      VALUES ('${itemId}', '2026-12-16', 25, 4);
      COMMIT;
    `);

    await Promise.all([z1, z2]);

    finalUnits = runPsql(
      asUser(USER_A, `SELECT completed_units FROM public.learning_items WHERE id = '${itemId}';`)
    ).split("\n").pop();
    assert.equal(finalUnits, "32"); // 25 + 3 + 4

    // 3. Concurrent session UPDATE and session INSERT
    const sUpdId = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed) VALUES ('${itemId}', '2026-12-16', 30, 5) RETURNING id;`
      )
    ).split("\n").pop();
    // completed_units is now 37

    const updTx = runPsqlAsync(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SET LOCAL "request.jwt.claim.sub" = '${USER_A}';
      UPDATE public.learning_sessions SET units_completed = 9 WHERE id = '${sUpdId}';
      SELECT pg_sleep(0.25);
      COMMIT;
    `);
    await sleep(60);
    const insTx = runPsqlAsync(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SET LOCAL "request.jwt.claim.sub" = '${USER_A}';
      INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed)
      VALUES ('${itemId}', '2026-12-16', 25, 2);
      COMMIT;
    `);
    await Promise.all([updTx, insTx]);

    finalUnits = runPsql(
      asUser(USER_A, `SELECT completed_units FROM public.learning_items WHERE id = '${itemId}';`)
    ).split("\n").pop();
    assert.equal(finalUnits, "43"); // 37 + (9 - 5) + 2

    // 4. Concurrent session DELETE and session UPDATE (on two different sessions of same item)
    const sDelId = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed) VALUES ('${itemId}', '2026-12-16', 20, 6) RETURNING id;`
      )
    ).split("\n").pop();
    // completed_units is now 49

    const delTx = runPsqlAsync(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SET LOCAL "request.jwt.claim.sub" = '${USER_A}';
      DELETE FROM public.learning_sessions WHERE id = '${sDelId}';
      SELECT pg_sleep(0.25);
      COMMIT;
    `);
    await sleep(60);
    const updTx2 = runPsqlAsync(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SET LOCAL "request.jwt.claim.sub" = '${USER_A}';
      UPDATE public.learning_sessions SET units_completed = 11 WHERE id = '${sUpdId}';
      COMMIT;
    `);
    await Promise.all([delTx, updTx2]);

    finalUnits = runPsql(
      asUser(USER_A, `SELECT completed_units FROM public.learning_items WHERE id = '${itemId}';`)
    ).split("\n").pop();
    assert.equal(finalUnits, "45"); // 49 - 6 + (11 - 9)

    // 5. Manual learning_items.completed_units update racing with concurrent session INSERT
    const manualTx = runPsqlAsync(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SET LOCAL "request.jwt.claim.sub" = '${USER_A}';
      UPDATE public.learning_items SET completed_units = 50 WHERE id = '${itemId}';
      SELECT pg_sleep(0.25);
      COMMIT;
    `);
    await sleep(60);
    const raceInsTx = runPsqlAsync(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SET LOCAL "request.jwt.claim.sub" = '${USER_A}';
      INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed)
      VALUES ('${itemId}', '2026-12-16', 35, 3);
      COMMIT;
    `);
    await Promise.all([manualTx, raceInsTx]);

    finalUnits = runPsql(
      asUser(USER_A, `SELECT completed_units FROM public.learning_items WHERE id = '${itemId}';`)
    ).split("\n").pop();
    assert.equal(finalUnits, "53"); // manualTx sets 50, then serialized raceInsTx adds +3 => 53
  });

  it("updates updated_at timestamps and cascades deletes cleanly", () => {
    const itemId = runPsql(
      asUser(
        USER_A,
        `
        INSERT INTO public.learning_items (title, item_type, completed_units)
        VALUES ('Cascade Test Item', 'other', 2)
        RETURNING id;
      `
      )
    ).split("\n").pop();

    const sessionId = runPsql(
      asUser(
        USER_A,
        `
        INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed)
        VALUES ('${itemId}', '2026-12-16', 30, 3)
        RETURNING id;
      `
      )
    ).split("\n").pop();

    // Verify updated_at advances on direct learning_items update
    const itemUpdatedAtDirect = runPsql(
      asUser(
        USER_A,
        `
        WITH before_ts AS (
          SELECT updated_at FROM public.learning_items WHERE id = '${itemId}'
        ),
        delayed AS (
          SELECT pg_sleep(0.05)
        ),
        upd AS (
          UPDATE public.learning_items
          SET status = 'active'
          FROM delayed
          WHERE id = '${itemId}'
          RETURNING updated_at
        )
        SELECT (upd.updated_at > before_ts.updated_at) FROM upd, before_ts;
      `
      )
    ).split("\n").pop();
    assert.equal(itemUpdatedAtDirect, "t");

    // Verify updated_at advances on learning_items when a positive-unit session is inserted
    const beforeItemTs = runPsql(
      asUser(USER_A, `SELECT updated_at FROM public.learning_items WHERE id = '${itemId}';`)
    ).split("\n").pop();
    runPsql(`SELECT pg_sleep(0.05);`);
    runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed) VALUES ('${itemId}', '2026-12-16', 20, 1);`
      )
    );
    const afterPosItemTs = runPsql(
      asUser(USER_A, `SELECT (updated_at > '${beforeItemTs}'::timestamptz) FROM public.learning_items WHERE id = '${itemId}';`)
    ).split("\n").pop();
    assert.equal(afterPosItemTs, "t");

    // Verify updated_at does NOT churn on learning_items when a zero-unit session is inserted
    const beforeZeroTs = runPsql(
      asUser(USER_A, `SELECT updated_at FROM public.learning_items WHERE id = '${itemId}';`)
    ).split("\n").pop();
    runPsql(`SELECT pg_sleep(0.05);`);
    runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed) VALUES ('${itemId}', '2026-12-16', 15, 0);`
      )
    );
    const afterZeroItemTs = runPsql(
      asUser(USER_A, `SELECT (updated_at = '${beforeZeroTs}'::timestamptz) FROM public.learning_items WHERE id = '${itemId}';`)
    ).split("\n").pop();
    assert.equal(afterZeroItemTs, "t");

    // Verify updated_at advances on learning_sessions update
    const updatedAtAdvanced = runPsql(
      asUser(
        USER_A,
        `
        WITH before_ts AS (
          SELECT updated_at FROM public.learning_sessions WHERE id = '${sessionId}'
        ),
        delayed AS (
          SELECT pg_sleep(0.05)
        ),
        upd AS (
          UPDATE public.learning_sessions
          SET notes = 'Updated note'
          FROM delayed
          WHERE id = '${sessionId}'
          RETURNING updated_at
        )
        SELECT (upd.updated_at > before_ts.updated_at) FROM upd, before_ts;
      `
      )
    ).split("\n").pop();
    assert.equal(updatedAtAdvanced, "t");

    // Deleting learning_item cascades to learning_sessions without trigger errors
    runPsql(asUser(USER_A, `DELETE FROM public.learning_items WHERE id = '${itemId}';`));
    const remainingSessions = runPsql(
      `SELECT count(*) FROM public.learning_sessions WHERE learning_item_id = '${itemId}';`
    );
    assert.equal(remainingSessions, "0");

    // Deleting auth.users cascades to all user learning_items and learning_sessions
    const userC = "33333333-3333-4333-8333-333333333333";
    runPsql(`INSERT INTO auth.users (id, email) VALUES ('${userC}', 'userc@example.com');`);
    const itemC = runPsql(
      asUser(userC, `INSERT INTO public.learning_items (title, item_type) VALUES ('User C Item', 'course') RETURNING id;`)
    ).split("\n").pop();
    runPsql(
      asUser(
        userC,
        `INSERT INTO public.learning_sessions (learning_item_id, session_date, minutes, units_completed) VALUES ('${itemC}', '2026-12-16', 50, 2);`
      )
    );

    runPsql(`DELETE FROM auth.users WHERE id = '${userC}';`);
    const countItemsC = runPsql(`SELECT count(*) FROM public.learning_items WHERE user_id = '${userC}';`);
    const countSessionsC = runPsql(`SELECT count(*) FROM public.learning_sessions WHERE user_id = '${userC}';`);
    assert.equal(countItemsC, "0");
    assert.equal(countSessionsC, "0");
  });
});
