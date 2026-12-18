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

const { parseSseBuffer, readAiChatSseStream } = await import(
  "@/lib/ai/sse-client"
);

describe("AI SSE client parser", () => {
  it("parses meta, chunk, done, and error events and preserves incomplete trailing frames", () => {
    const part1 =
      'event: meta\ndata: {"conversationId":"c1","conversationTitle":"My Day","quota":{"used":1,"limit":100,"remaining":99,"usageDate":"2026-12-18"}}\n\n' +
      'event: chunk\ndata: {"text":"Hello "}\n\n' +
      'event: chunk\ndata: {"te';

    const first = parseSseBuffer(part1);
    assert.equal(first.events.length, 2);
    assert.equal(first.events[0].event, "meta");
    assert.equal(first.events[0].data.conversationTitle, "My Day");
    assert.equal(first.events[0].data.quota.remaining, 99);
    assert.equal(first.events[1].event, "chunk");
    assert.equal(first.events[1].data.text, "Hello ");
    assert.equal(first.remaining, 'event: chunk\ndata: {"te');

    const part2 =
      first.remaining +
      'xt":"world!"}\n\n' +
      'event: done\ndata: {"messageId":"m1","usage":{"promptTokens":120,"completionTokens":15}}\n\n';

    const second = parseSseBuffer(part2);
    assert.equal(second.events.length, 2);
    assert.deepEqual(second.events[0], {
      event: "chunk",
      data: { text: "world!" },
    });
    assert.deepEqual(second.events[1], {
      event: "done",
      data: {
        messageId: "m1",
        usage: { promptTokens: 120, completionTokens: 15 },
      },
    });
    assert.equal(second.remaining, "");
  });

  it("handles CRLF framing, SSE comments, malformed JSON, and error events safely", () => {
    const raw =
      ": keep-alive\r\n\r\n" +
      'event: chunk\r\ndata: {broken-json\r\n\r\n' +
      'event: unknown\r\ndata: {"foo":"bar"}\r\n\r\n' +
      'event: error\r\ndata: {"message":"Rate limit reached."}\r\n\r\n';

    const { events, remaining } = parseSseBuffer(raw);
    assert.equal(remaining, "");
    assert.deepEqual(events, [
      { event: "error", data: { message: "Rate limit reached." } },
    ]);
  });

  it("streams chunks end-to-end through readAiChatSseStream including split UTF-8 bytes", async () => {
    const encoder = new TextEncoder();
    const fullSse =
      'event: meta\ndata: {"conversationId":"c2","conversationTitle":"Budget","quota":{"used":3,"limit":50,"remaining":47,"usageDate":"2026-12-18"}}\n\n' +
      'event: chunk\ndata: {"text":"PKR 5,000 — done ✓"}\n\n' +
      'event: done\ndata: {"messageId":"m2","usage":{"promptTokens":null,"completionTokens":8}}\n\n';

    const bytes = encoder.encode(fullSse);
    // Deliberately split into tiny 7-byte slices to stress multi-byte UTF-8 and SSE boundaries
    const slices = [];
    for (let i = 0; i < bytes.length; i += 7) {
      slices.push(bytes.slice(i, i + 7));
    }

    const stream = new ReadableStream({
      start(controller) {
        for (const slice of slices) {
          controller.enqueue(slice);
        }
        controller.close();
      },
    });

    const received = [];
    await readAiChatSseStream(stream.getReader(), (ev) => {
      received.push(ev);
    });

    assert.deepEqual(
      received.map((e) => e.event),
      ["meta", "chunk", "done"]
    );
    assert.equal(received[1].data.text, "PKR 5,000 — done ✓");
    assert.equal(received[2].data.messageId, "m2");
  });
});
