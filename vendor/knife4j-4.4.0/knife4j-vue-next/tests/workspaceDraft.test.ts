import { describe, expect, it } from "vitest";
import { parseDebugWorkspaceDraft } from "../src/core/workspaceDraft";

describe("parseDebugWorkspaceDraft", () => {
  it("restores request values with safe defaults", () => {
    const draft = parseDebugWorkspaceDraft(
      JSON.stringify({
        version: 1,
        path: { id: "42", ignored: 1 },
        query: { keyword: "stream" },
        header: { Authorization: "Bearer token" },
        cookie: {},
        customHeaders: [{ name: "X-Trace", value: "abc" }, null],
        body: '{"message":"hello"}',
        bodyMediaType: "application/json",
        streamMode: "on",
        idleTimeout: 120_000
      })
    );

    expect(draft).toEqual({
      version: 1,
      path: { id: "42" },
      query: { keyword: "stream" },
      header: { Authorization: "Bearer token" },
      cookie: {},
      customHeaders: [{ name: "X-Trace", value: "abc" }],
      body: '{"message":"hello"}',
      bodyMediaType: "application/json",
      streamMode: "on",
      idleTimeout: 120_000
    });
  });

  it("ignores malformed data and unsupported versions", () => {
    expect(parseDebugWorkspaceDraft("{")).toBeNull();
    expect(
      parseDebugWorkspaceDraft(JSON.stringify({ version: 2, body: "ignored" }))
    ).toBeNull();
  });

  it("falls back when stream settings are invalid", () => {
    const draft = parseDebugWorkspaceDraft(
      JSON.stringify({
        version: 1,
        streamMode: "unknown",
        idleTimeout: -1
      })
    );

    expect(draft?.streamMode).toBe("auto");
    expect(draft?.idleTimeout).toBe(60_000);
    expect(draft?.path).toEqual({});
    expect(draft?.customHeaders).toEqual([]);
  });
});
