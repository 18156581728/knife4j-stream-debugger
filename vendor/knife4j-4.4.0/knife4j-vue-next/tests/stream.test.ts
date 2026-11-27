import { describe, expect, it } from "vitest";
import { createSseParser, type SseEvent } from "../src/core/stream/SseParser";
import { createLineParser, type LineEvent } from "../src/core/stream/LineStreamParser";
import {
  detectStream,
  getStreamKindByMediaType
} from "../src/core/stream/StreamDetector";
import { StreamState } from "../src/core/stream/StreamState";
import { buildCurl, buildDebugRequest } from "../src/core/request";
import { parseEventJson, rawEventData } from "../src/core/eventJson";
import type { OperationRecord } from "../src/types/openapi";

function collectSse(): { events: SseEvent[]; parser: ReturnType<typeof createSseParser> } {
  const events: SseEvent[] = [];
  const parser = createSseParser({ onEvent: event => events.push(event) });
  return { events, parser };
}

describe("SSE parser", () => {
  it("handles an event split across network chunks", () => {
    const { events, parser } = collectSse();
    parser.feed("event: notice\r\nid: 7\r\ndata: 中");
    parser.feed("文内容\r\n");
    parser.feed("\r\n");
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      event: "notice",
      id: "7",
      data: "中文内容",
      parseWarning: null
    });
  });

  it("merges multi-line data and ignores comments", () => {
    const { events, parser } = collectSse();
    parser.feed(": heartbeat\n\ndata: line-1\ndata: line-2\n\n");
    expect(events).toHaveLength(1);
    expect(events[0].data).toBe("line-1\nline-2");
  });

  it("handles multiple events in one chunk", () => {
    const { events, parser } = collectSse();
    parser.feed("data: one\n\ndata: two\n\n");
    expect(events.map(event => event.data)).toEqual(["one", "two"]);
  });

  it("marks invalid JSON without discarding the event", () => {
    const { events, parser } = collectSse();
    parser.feed('data: {"broken":}\n\n');
    expect(events).toHaveLength(1);
    expect(events[0].data).toContain("broken");
    expect(events[0].parseWarning).toContain("JSON");
  });

  it("flushes a final unterminated event at EOF", () => {
    const { events, parser } = collectSse();
    parser.feed("data: final");
    parser.finish();
    expect(events[0].data).toBe("final");
  });
});

describe("line parser", () => {
  it("preserves a split NDJSON line", () => {
    const events: LineEvent[] = [];
    const parser = createLineParser("ndjson", { onEvent: event => events.push(event) });
    parser.feed('{"message":"中');
    parser.feed('文"}\n');
    expect(events).toHaveLength(1);
    expect(events[0].data).toEqual({ message: "中文" });
  });

  it("splits JSON sequences", () => {
    const events: LineEvent[] = [];
    const parser = createLineParser("json-seq", { onEvent: event => events.push(event) });
    parser.feed('\u001E{"index":1}\n\u001E{"index":2}\n');
    parser.finish();
    expect(events.map(event => (event.data as { index: number }).index)).toEqual([1, 2]);
  });
});

describe("stream detection", () => {
  it("recognizes standard streaming media types", () => {
    expect(getStreamKindByMediaType("text/event-stream;charset=UTF-8")).toBe("sse");
    expect(getStreamKindByMediaType("application/x-ndjson")).toBe("ndjson");
  });

  it("does not classify normal JSON as a stream by default", () => {
    expect(
      detectStream({
        mediaTypes: ["application/json"],
        responseContentType: "application/json"
      }).enabled
    ).toBe(false);
  });

  it("supports an explicit stream extension", () => {
    expect(
      detectStream({
        mediaTypes: ["application/json"],
        streamFlag: true
      })
    ).toMatchObject({ enabled: true, kind: "text", source: "extension" });
  });
});

describe("stream state", () => {
  it("rejects terminal state regression", () => {
    const state = new StreamState();
    expect(state.transition("connecting")).toBe(true);
    expect(state.transition("open")).toBe(true);
    expect(state.transition("streaming")).toBe(true);
    expect(state.transition("completed")).toBe(true);
    expect(state.transition("streaming")).toBe(false);
  });
});

describe("request construction", () => {
  const operation = {
    method: "POST",
    path: "/items/{id}"
  } as OperationRecord;

  it("replaces path parameters and appends query parameters", () => {
    const request = buildDebugRequest(operation, {
      path: { id: "中文 1" },
      query: { expand: "true", empty: "" },
      header: { "X-Debug-Token": "secret" },
      cookie: {},
      body: '{"name":"demo"}',
      bodyMediaType: "application/json",
      globalHeaders: { Authorization: "Bearer token" }
    });
    expect(request.url).toBe("/items/%E4%B8%AD%E6%96%87%201?expand=true");
    expect(request.headers["Content-Type"]).toBe("application/json");
    expect(request.headers.Authorization).toBe("Bearer token");
  });

  it("redacts secrets in curl output", () => {
    const curl = buildCurl({
      url: "/items",
      method: "GET",
      headers: { Authorization: "Bearer secret", Accept: "application/json" },
      credentials: "same-origin"
    });
    expect(curl).toContain("<redacted>");
    expect(curl).not.toContain("Bearer secret");
  });
});

describe("event JSON formatting", () => {
  it("pretty prints JSON strings from SSE events", () => {
    const parsed = parseEventJson('{"type":"progress","message":"处理中"}');
    expect(parsed?.formatted).toBe(
      '{\n  "type": "progress",\n  "message": "处理中"\n}'
    );
    expect(parsed?.value).toMatchObject({ type: "progress" });
  });

  it("formats object events and preserves raw content for invalid JSON", () => {
    expect(parseEventJson({ type: "thinking" })?.formatted).toContain('"thinking"');
    expect(parseEventJson("{not-json}")).toBeNull();
    expect(rawEventData("{not-json}")).toBe("{not-json}");
  });
});
