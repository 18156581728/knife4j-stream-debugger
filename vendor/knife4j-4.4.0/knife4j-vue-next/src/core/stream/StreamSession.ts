import type { StreamKind } from "../../types/openapi";
import { StreamBuffer, type DebugStreamEvent } from "./StreamBuffer";
import { StreamState, type StreamPhase } from "./StreamState";
import { createSseParser } from "./SseParser";
import { createLineParser } from "./LineStreamParser";

let nextSessionId = 1;

export interface StreamSnapshot {
  id: string;
  phase: StreamPhase;
  httpStatus: number | null;
  contentType: string;
  streamKind: StreamKind;
  streamSource: string | null;
  startedAt: number;
  firstChunkAt: number | null;
  firstEventAt: number | null;
  endedAt: number | null;
  elapsed: number;
  firstEventCost: number | null;
  headers: Record<string, string>;
  rawText: string;
  events: DebugStreamEvent[];
  eventCount: number;
  receivedChars: number;
  receivedBytes: number;
  truncated: boolean;
  error: { message: string; name?: string } | null;
  timeoutType: string | null;
  updatedAt: number;
}

export class StreamSession {
  readonly id: string;
  private state = new StreamState();
  private buffer = new StreamBuffer();
  private kind: StreamKind;
  private source: string | null;
  private startedAt = Date.now();
  private firstChunkAt: number | null = null;
  private firstEventAt: number | null = null;
  private endedAt: number | null = null;
  private httpStatus: number | null = null;
  private contentType = "";
  private headers: Record<string, string> = {};
  private error: { message: string; name?: string } | null = null;
  private timeoutType: string | null = null;
  private parser: ReturnType<typeof createSseParser> | ReturnType<typeof createLineParser>;

  constructor(options: { kind?: StreamKind; source?: string | null } = {}) {
    this.id = `stream-${nextSessionId++}`;
    this.kind = options.kind || "text";
    this.source = options.source || null;
    this.parser = this.createParser();
  }

  private createParser() {
    if (this.kind === "sse") {
      return createSseParser({
        onEvent: event => {
          this.firstEventAt ??= event.receivedAt;
          this.buffer.appendEvent(event);
        }
      });
    }
    return createLineParser(this.kind, {
      onEvent: event => {
        this.firstEventAt ??= event.receivedAt;
        this.buffer.appendEvent(event);
      }
    });
  }

  begin(): this {
    this.startedAt = Date.now();
    this.state.transition("connecting");
    return this;
  }

  setKind(kind: StreamKind, source: string | null): void {
    if (this.state.isTerminal() || kind === this.kind) {
      return;
    }
    this.parser.finish();
    this.kind = kind;
    this.source = source;
    this.parser = this.createParser();
  }

  opened(details: {
    httpStatus: number;
    contentType: string;
    headers: Record<string, string>;
    kind: StreamKind;
    source: string | null;
  }): void {
    this.httpStatus = details.httpStatus;
    this.contentType = details.contentType;
    this.headers = details.headers;
    this.setKind(details.kind, details.source);
    this.state.transition("open");
  }

  feed(text: string, byteLength: number): boolean {
    if (this.state.isTerminal()) {
      return false;
    }
    if (this.state.phase === "open") {
      this.state.transition("streaming");
    }
    this.firstChunkAt ??= Date.now();
    this.buffer.appendText(text, byteLength);
    this.parser.feed(text);
    return true;
  }

  finish(): void {
    if (this.state.isTerminal()) {
      return;
    }
    this.parser.finish();
    this.endedAt = Date.now();
    this.state.transition("completed");
  }

  cancel(): void {
    if (this.state.isTerminal()) {
      return;
    }
    this.endedAt = Date.now();
    this.state.transition("cancelled");
  }

  fail(message: string, details: { name?: string } = {}): void {
    if (this.state.isTerminal()) {
      return;
    }
    this.error = { message, name: details.name };
    this.endedAt = Date.now();
    this.state.transition("error");
  }

  timeout(type: string): void {
    if (this.state.isTerminal()) {
      return;
    }
    this.timeoutType = type;
    this.error = { message: `${type} 超时` };
    this.endedAt = Date.now();
    this.state.transition("timeout");
  }

  get phase(): StreamPhase {
    return this.state.phase;
  }

  snapshot(): StreamSnapshot {
    const now = Date.now();
    const endAt = this.endedAt ?? now;
    const data = this.buffer.snapshot();
    return {
      id: this.id,
      phase: this.state.phase,
      httpStatus: this.httpStatus,
      contentType: this.contentType,
      streamKind: this.kind,
      streamSource: this.source,
      startedAt: this.startedAt,
      firstChunkAt: this.firstChunkAt,
      firstEventAt: this.firstEventAt,
      endedAt: this.endedAt,
      elapsed: Math.max(0, endAt - this.startedAt),
      firstEventCost:
        this.firstEventAt == null ? null : Math.max(0, this.firstEventAt - this.startedAt),
      headers: { ...this.headers },
      rawText: data.rawText,
      events: data.events,
      eventCount: data.eventCount,
      receivedChars: data.receivedChars,
      receivedBytes: data.receivedBytes,
      truncated: data.truncated,
      error: this.error,
      timeoutType: this.timeoutType,
      updatedAt: now
    };
  }
}
