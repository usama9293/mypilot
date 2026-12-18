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
const USER_C = "33333333-3333-4333-8333-333333333333";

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

describe("AI Assistant M6-1A Migration (20261217133000_create_ai_assistant.sql)", () => {
  before(async () => {
    assert.ok(fs.existsSync(POSTGRES), `postgres binary not found at ${POSTGRES}`);
    pgPort = await getFreePort();
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "mypilot-pg18-ai-"));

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

    // Apply all migrations in chronological order to verify full compatibility
    const migrationFiles = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    assert.ok(
      migrationFiles.includes("20261217133000_create_ai_assistant.sql"),
      "AI assistant migration file must exist"
    );

    for (const file of migrationFiles) {
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
      runPsql(sql);
    }

    // Seed test users (profiles created automatically by handle_new_user trigger)
    runPsql(`
      INSERT INTO auth.users (id, email, raw_user_meta_data)
      VALUES
        ('${USER_A}', 'usera@example.com', '{"full_name":"User A"}'::jsonb),
        ('${USER_B}', 'userb@example.com', '{"full_name":"User B"}'::jsonb),
        ('${USER_C}', 'userc@example.com', '{"full_name":"User C"}'::jsonb);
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

  it("creates tables, indexes, defaults, constraints, and function security settings", () => {
    const indexes = runPsql(`
      SELECT indexname
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename IN ('ai_conversations', 'ai_messages', 'ai_daily_usage')
      ORDER BY indexname;
    `).split("\n");

    assert.ok(indexes.includes("ai_conversations_user_id_active_updated_idx"));
    assert.ok(indexes.includes("ai_conversations_user_id_updated_idx"));
    assert.ok(indexes.includes("ai_messages_user_id_conv_created_idx"));
    assert.ok(indexes.includes("ai_messages_conv_owner_idx"));

    // Verify function security attributes (SECURITY INVOKER vs SECURITY DEFINER and search_path="")
    const fnMeta = runPsql(`
      SELECT p.proname, p.prosecdef, p.proconfig::text,
             has_function_privilege('public', p.oid, 'EXECUTE'),
             has_function_privilege('anon', p.oid, 'EXECUTE'),
             has_function_privilege('authenticated', p.oid, 'EXECUTE')
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.proname IN (
          'set_ai_conversations_updated_at',
          'touch_ai_conversation_updated_at',
          'consume_ai_daily_quota'
        )
      ORDER BY p.proname;
    `).split("\n");

    assert.equal(fnMeta[0], 'consume_ai_daily_quota|t|{"search_path=\\"\\""}|f|f|t');
    assert.equal(fnMeta[1], 'set_ai_conversations_updated_at|f|{"search_path=\\"\\""}|f|f|f');
    assert.equal(fnMeta[2], 'touch_ai_conversation_updated_at|f|{"search_path=\\"\\""}|f|f|f');

    // Defaults on ai_conversations
    const convRow = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.ai_conversations DEFAULT VALUES RETURNING user_id, title;`
      )
    );
    assert.equal(convRow, `${USER_A}|New conversation`);

    // Constraints on title, role, content, tokens
    assert.match(
      runPsql(asUser(USER_A, `INSERT INTO public.ai_conversations (title) VALUES ('  Leading');`), { expectError: true }),
      /ai_conversations_title_valid/
    );
    assert.match(
      runPsql(asUser(USER_A, `INSERT INTO public.ai_conversations (title) VALUES ('${"t".repeat(121)}');`), { expectError: true }),
      /ai_conversations_title_valid/
    );

    const convId = runPsql(
      asUser(USER_A, `INSERT INTO public.ai_conversations (title) VALUES ('Daily planning') RETURNING id;`)
    );

    // role='system' rejected
    assert.match(
      runPsql(
        asUser(USER_A, `INSERT INTO public.ai_messages (conversation_id, role, content) VALUES ('${convId}', 'system', 'override');`),
        { expectError: true }
      ),
      /ai_messages_role_valid/
    );

    // blank content rejected
    assert.match(
      runPsql(
        asUser(USER_A, `INSERT INTO public.ai_messages (conversation_id, role, content) VALUES ('${convId}', 'user', '   ');`),
        { expectError: true }
      ),
      /ai_messages_content_valid/
    );

    // negative tokens rejected
    assert.match(
      runPsql(
        asUser(USER_A, `INSERT INTO public.ai_messages (conversation_id, role, content, prompt_tokens) VALUES ('${convId}', 'assistant', 'Hi', -1);`),
        { expectError: true }
      ),
      /ai_messages_prompt_tokens_valid/
    );
  });

  it("enforces cross-user RLS isolation and composite ownership foreign keys", () => {
    const convA = runPsql(
      asUser(USER_A, `INSERT INTO public.ai_conversations (title) VALUES ('User A Private Thread') RETURNING id;`)
    );

    const msgA = runPsql(
      asUser(
        USER_A,
        `INSERT INTO public.ai_messages (conversation_id, role, content, model, prompt_tokens, completion_tokens)
         VALUES ('${convA}', 'user', 'Summarize my week', 'gemini-2.5-flash', 120, 45)
         RETURNING id;`
      )
    );

    // User B cannot see, update, or delete User A's conversation
    assert.equal(
      runPsql(asUser(USER_B, `SELECT count(*) FROM public.ai_conversations WHERE id = '${convA}';`)),
      "0"
    );
    assert.equal(
      runPsql(asUser(USER_B, `UPDATE public.ai_conversations SET title = 'Hacked' WHERE id = '${convA}' RETURNING id;`)),
      ""
    );
    assert.equal(
      runPsql(asUser(USER_B, `DELETE FROM public.ai_conversations WHERE id = '${convA}' RETURNING id;`)),
      ""
    );

    // User B cannot read User A's messages
    assert.equal(
      runPsql(asUser(USER_B, `SELECT count(*) FROM public.ai_messages WHERE id = '${msgA}';`)),
      "0"
    );

    // User B cannot attach a message to User A's conversation (composite FK rejects)
    assert.match(
      runPsql(
        asUser(USER_B, `INSERT INTO public.ai_messages (conversation_id, role, content) VALUES ('${convA}', 'user', 'Intrusion');`),
        { expectError: true }
      ),
      /ai_messages_conversation_owner_fkey/
    );

    // anon has zero table or RPC privileges
    assert.match(
      runPsql(`BEGIN; SET LOCAL ROLE anon; SELECT * FROM public.ai_conversations; COMMIT;`, { expectError: true }),
      /permission denied/i
    );
    assert.match(
      runPsql(`BEGIN; SET LOCAL ROLE anon; SELECT * FROM public.consume_ai_daily_quota(); COMMIT;`, { expectError: true }),
      /permission denied/i
    );
  });

  it("enforces append-only ai_messages, read-only ai_daily_usage, and least-privilege column grants", () => {
    const convA = runPsql(
      asUser(USER_A, `INSERT INTO public.ai_conversations (title) VALUES ('Permissions Thread') RETURNING id;`)
    );
    const msgA = runPsql(
      asUser(USER_A, `INSERT INTO public.ai_messages (conversation_id, role, content) VALUES ('${convA}', 'user', 'Immutable message') RETURNING id;`)
    );

    // ai_messages is strictly append-only for authenticated (no UPDATE, no DELETE)
    assert.match(
      runPsql(asUser(USER_A, `UPDATE public.ai_messages SET content = 'Edited' WHERE id = '${msgA}';`), { expectError: true }),
      /permission denied/i
    );
    assert.match(
      runPsql(asUser(USER_A, `DELETE FROM public.ai_messages WHERE id = '${msgA}';`), { expectError: true }),
      /permission denied/i
    );

    // ai_daily_usage is strictly read-only for authenticated
    assert.match(
      runPsql(asUser(USER_A, `INSERT INTO public.ai_daily_usage (user_id, usage_date, request_count) VALUES ('${USER_A}', '2026-12-17', 0);`), { expectError: true }),
      /permission denied/i
    );
    assert.match(
      runPsql(asUser(USER_A, `UPDATE public.ai_daily_usage SET request_count = 0 WHERE user_id = '${USER_A}';`), { expectError: true }),
      /permission denied/i
    );
    assert.match(
      runPsql(asUser(USER_A, `DELETE FROM public.ai_daily_usage WHERE user_id = '${USER_A}';`), { expectError: true }),
      /permission denied/i
    );

    // Protected columns on ai_conversations and ai_messages
    for (const badSql of [
      `INSERT INTO public.ai_conversations (user_id, title) VALUES ('${USER_B}', 'Spoof');`,
      `INSERT INTO public.ai_conversations (id, title) VALUES (gen_random_uuid(), 'Spoof');`,
      `UPDATE public.ai_conversations SET user_id = '${USER_B}' WHERE id = '${convA}';`,
      `UPDATE public.ai_conversations SET updated_at = now() WHERE id = '${convA}';`,
      `INSERT INTO public.ai_messages (user_id, conversation_id, role, content) VALUES ('${USER_B}', '${convA}', 'user', 'Spoof');`,
      `INSERT INTO public.ai_messages (id, conversation_id, role, content) VALUES (gen_random_uuid(), '${convA}', 'user', 'Spoof');`,
    ]) {
      assert.match(runPsql(asUser(USER_A, badSql), { expectError: true }), /permission denied/i);
    }

    // Defense-in-depth trigger blocks ownership changes even for privileged callers
    assert.match(
      runPsql(`UPDATE public.ai_conversations SET user_id = '${USER_B}' WHERE id = '${convA}';`, { expectError: true }),
      /AI conversation ownership cannot be changed/
    );
  });

  it("enforces daily quota limits, zero limits, auth checks, and timezone boundaries in consume_ai_daily_quota()", () => {
    // Configure User A (UTC+14, limit=2) and User B (UTC-11, limit=0) — 25 hours apart => guaranteed different calendar dates!
    runPsql(`
      UPDATE public.profiles SET timezone = 'Pacific/Kiritimati', ai_daily_limit = 2 WHERE id = '${USER_A}';
      UPDATE public.profiles SET timezone = 'Pacific/Niue', ai_daily_limit = 0 WHERE id = '${USER_B}';
    `);

    const r1 = runPsql(asUser(USER_A, `SELECT allowed, used_count, daily_limit, remaining_count, usage_date FROM public.consume_ai_daily_quota();`));
    const [a1, u1, l1, rem1, dA] = r1.split("|");
    assert.equal(a1, "t");
    assert.equal(u1, "1");
    assert.equal(l1, "2");
    assert.equal(rem1, "1");

    const r2 = runPsql(asUser(USER_A, `SELECT allowed, used_count, daily_limit, remaining_count, usage_date FROM public.consume_ai_daily_quota();`));
    assert.equal(r2, `t|2|2|0|${dA}`);

    // 3rd call exceeds limit -> allowed=f, count stays 2
    const r3 = runPsql(asUser(USER_A, `SELECT allowed, used_count, daily_limit, remaining_count, usage_date FROM public.consume_ai_daily_quota();`));
    assert.equal(r3, `f|2|2|0|${dA}`);

    // User A can read own usage row; User B cannot see User A's usage row
    assert.equal(
      runPsql(asUser(USER_A, `SELECT request_count FROM public.ai_daily_usage WHERE usage_date = '${dA}';`)),
      "2"
    );
    assert.equal(
      runPsql(asUser(USER_B, `SELECT count(*) FROM public.ai_daily_usage;`)),
      "0"
    );

    // User B (limit=0, UTC-11) -> denied immediately, and usage_date < User A's usage_date
    const rB = runPsql(asUser(USER_B, `SELECT allowed, used_count, daily_limit, remaining_count, usage_date FROM public.consume_ai_daily_quota();`));
    const [aB, uB, lB, remB, dB] = rB.split("|");
    assert.equal(aB, "f");
    assert.equal(uB, "0");
    assert.equal(lB, "0");
    assert.equal(remB, "0");
    assert.ok(dA > dB, `Expected Pacific/Kiritimati date (${dA}) > Pacific/Niue date (${dB})`);

    // Unauthenticated invocation rejected
    assert.match(
      runPsql(`BEGIN; SET LOCAL ROLE authenticated; SELECT * FROM public.consume_ai_daily_quota(); COMMIT;`, { expectError: true }),
      /Authentication required/
    );
  });

  it("prevents concurrent requests from bypassing ai_daily_limit", async () => {
    // User C has daily_limit = 3 and no existing ai_daily_usage row yet
    runPsql(`
      UPDATE public.profiles SET timezone = 'Asia/Karachi', ai_daily_limit = 3 WHERE id = '${USER_C}';
    `);

    const makeCall = () =>
      runPsqlAsync(`
        BEGIN;
        SET LOCAL ROLE authenticated;
        SET LOCAL "request.jwt.claim.sub" = '${USER_C}';
        SELECT allowed, used_count, daily_limit, remaining_count FROM public.consume_ai_daily_quota();
        COMMIT;
      `);

    // Fire 6 truly concurrent quota calls simultaneously
    const results = await Promise.all([
      makeCall(),
      makeCall(),
      makeCall(),
      makeCall(),
      makeCall(),
      makeCall(),
    ]);

    const parsed = results.map((line) => {
      const [allowed, used, limit, remaining] = line.split("|");
      return {
        allowed: allowed === "t",
        used: Number(used),
        limit: Number(limit),
        remaining: Number(remaining),
      };
    });

    const allowedCalls = parsed.filter((r) => r.allowed);
    const deniedCalls = parsed.filter((r) => !r.allowed);

    assert.equal(allowedCalls.length, 3, `Expected exactly 3 allowed calls, got ${allowedCalls.length}`);
    assert.equal(deniedCalls.length, 3, `Expected exactly 3 denied calls, got ${deniedCalls.length}`);
    assert.deepEqual(
      allowedCalls.map((r) => r.used).sort((a, b) => a - b),
      [1, 2, 3]
    );

    const finalCount = runPsql(
      `SELECT request_count FROM public.ai_daily_usage WHERE user_id = '${USER_C}';`
    );
    assert.equal(finalCount, "3");
  });

  it("updates updated_at on conversation edits and message inserts, and cascades deletes cleanly", async () => {
    const convA = runPsql(
      asUser(USER_A, `INSERT INTO public.ai_conversations (title) VALUES ('Cascade Thread') RETURNING id;`)
    );

    const beforeMsgTs = runPsql(
      asUser(USER_A, `SELECT updated_at FROM public.ai_conversations WHERE id = '${convA}';`)
    );
    runPsql(`SELECT pg_sleep(0.05);`);

    runPsql(
      asUser(USER_A, `INSERT INTO public.ai_messages (conversation_id, role, content) VALUES ('${convA}', 'user', 'Hello');`)
    );

    // Inserting a message must advance parent ai_conversations.updated_at while preserving title
    const afterMsgCheck = runPsql(
      asUser(
        USER_A,
        `SELECT (updated_at > '${beforeMsgTs}'::timestamptz), title FROM public.ai_conversations WHERE id = '${convA}';`
      )
    );
    assert.equal(afterMsgCheck, "t|Cascade Thread");

    // Concurrent message inserts into the same conversation must succeed without deadlocks
    const m1 = runPsqlAsync(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SET LOCAL "request.jwt.claim.sub" = '${USER_A}';
      INSERT INTO public.ai_messages (conversation_id, role, content) VALUES ('${convA}', 'user', 'Concurrent 1');
      SELECT pg_sleep(0.15);
      COMMIT;
    `);
    const m2 = runPsqlAsync(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SET LOCAL "request.jwt.claim.sub" = '${USER_A}';
      INSERT INTO public.ai_messages (conversation_id, role, content) VALUES ('${convA}', 'assistant', 'Concurrent 2');
      COMMIT;
    `);
    await Promise.all([m1, m2]);

    assert.equal(
      runPsql(asUser(USER_A, `SELECT count(*) FROM public.ai_messages WHERE conversation_id = '${convA}';`)),
      "3"
    );

    // updated_at advances on rename
    const advanced = runPsql(
      asUser(
        USER_A,
        `
        WITH before_ts AS (
          SELECT updated_at FROM public.ai_conversations WHERE id = '${convA}'
        ),
        delayed AS (
          SELECT pg_sleep(0.05)
        ),
        upd AS (
          UPDATE public.ai_conversations
          SET title = 'Renamed Thread'
          FROM delayed
          WHERE id = '${convA}'
          RETURNING updated_at
        )
        SELECT (upd.updated_at > before_ts.updated_at) FROM upd, before_ts;
      `
      )
    );
    assert.equal(advanced, "t");

    // Deleting conversation cascades to ai_messages even though authenticated has no direct DELETE grant on ai_messages
    runPsql(asUser(USER_A, `DELETE FROM public.ai_conversations WHERE id = '${convA}';`));
    assert.equal(
      runPsql(`SELECT count(*) FROM public.ai_messages WHERE conversation_id = '${convA}';`),
      "0"
    );

    // Deleting auth.users cascades to ai_conversations, ai_messages, and ai_daily_usage
    const userD = "44444444-4444-4444-8444-444444444444";
    runPsql(`INSERT INTO auth.users (id, email) VALUES ('${userD}', 'userd@example.com');`);
    const convD = runPsql(
      asUser(userD, `INSERT INTO public.ai_conversations (title) VALUES ('User D Thread') RETURNING id;`)
    );
    runPsql(
      asUser(userD, `INSERT INTO public.ai_messages (conversation_id, role, content) VALUES ('${convD}', 'user', 'Bye');`)
    );
    runPsql(asUser(userD, `SELECT * FROM public.consume_ai_daily_quota();`));

    runPsql(`DELETE FROM auth.users WHERE id = '${userD}';`);
    assert.equal(runPsql(`SELECT count(*) FROM public.ai_conversations WHERE user_id = '${userD}';`), "0");
    assert.equal(runPsql(`SELECT count(*) FROM public.ai_messages WHERE user_id = '${userD}';`), "0");
    assert.equal(runPsql(`SELECT count(*) FROM public.ai_daily_usage WHERE user_id = '${userD}';`), "0");
  });
});
