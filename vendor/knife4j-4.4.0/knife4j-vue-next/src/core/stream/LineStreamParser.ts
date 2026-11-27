import type { StreamKind } from "../../types/openapi";

export interface LineEvent {
  sequence: number;
  event: string;
  id: string;
  retry: number | null;
  data: unknown;
  raw: string;
  receivedAt: number;
  parseWarning: string | null;
}

function createEvent(
  sequence: number,
  kind: StreamKind,
  raw: string,
  now: number
): LineEvent {
  let data: unknown = raw;
  let parseWarning: string | null = null;
  if (kind === "ndjson" || kind === "json-seq") {
    const trimmed = raw.trim();
    if (trimmed) {
      try {
        data = JSON.parse(trimmed);
      } catch (error) {
        parseWarning = `JSON 数据格式无效：${error instanceof Error ? error.message : String(error)}`;
      }
    }
  }
  return {
    sequence,
    event: kind,
    id: "",
    retry: null,
    data,
    raw,
    receivedAt: now,
    parseWarning
  };
}

export function createLineParser(
  kind: StreamKind,
  handlers: { onEvent?: (event: LineEvent) => void } = {}
) {
  let buffer = "";
  let sequence = 0;

  function emit(raw: string): void {
    if (raw == null || raw === "") {
      return;
    }
    sequence += 1;
    handlers.onEvent?.(createEvent(sequence, kind, raw, Date.now()));
  }

  function consume(final: boolean): void {
    if (kind === "json-seq") {
      const parts = buffer.split("\u001E");
      buffer = final ? "" : parts.pop() || "";
      parts.forEach(part => {
        if (part.trim()) {
          emit(part.trim());
        }
      });
      if (final && buffer.trim()) {
        emit(buffer.trim());
        buffer = "";
      }
      return;
    }

    const parts = buffer.split(/\r?\n/);
    buffer = final ? "" : parts.pop() || "";
    parts.forEach(line => {
      if (line.trim()) {
        emit(kind === "text" ? line : line.trim());
      }
    });
    if (final && buffer.trim()) {
      emit(buffer);
      buffer = "";
    }
  }

  return {
    feed(textChunk: unknown): void {
      if (textChunk == null || textChunk === "") {
        return;
      }
      buffer += String(textChunk);
      consume(false);
    },
    finish(): void {
      consume(true);
    },
    getBuffer(): string {
      return buffer;
    }
  };
}
