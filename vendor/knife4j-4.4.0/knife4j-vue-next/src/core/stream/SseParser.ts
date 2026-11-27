export interface SseEvent {
  sequence: number;
  event: string;
  id: string;
  retry: number | null;
  data: string;
  raw: string;
  receivedAt: number;
  parseWarning: string | null;
}

export interface SseParserHandlers {
  onEvent?: (event: SseEvent) => void;
  onComment?: (comment: { comment: string; receivedAt: number; raw: string }) => void;
  onWarning?: (warning: { message: string; raw: string }) => void;
}

const EVENT_SEPARATOR = /\r?\n\r?\n/;

function parseJsonWarning(data: string): string | null {
  const trimmed = data.trim();
  if (!trimmed || (!trimmed.startsWith("{") && !trimmed.startsWith("["))) {
    return null;
  }
  try {
    JSON.parse(trimmed);
    return null;
  } catch (error) {
    return `JSON 数据格式无效：${error instanceof Error ? error.message : String(error)}`;
  }
}

export function createSseParser(handlers: SseParserHandlers = {}) {
  let buffer = "";
  let sequence = 0;
  let started = false;

  function processBlock(raw: string, receivedAt: number): void {
    const fields = {
      event: "message",
      id: "",
      retry: null as number | null,
      data: [] as string[]
    };
    const comments: string[] = [];
    let recognized = false;

    raw.split(/\r?\n/).forEach(line => {
      if (line === "") {
        return;
      }
      if (line.startsWith(":")) {
        comments.push(line.slice(1).replace(/^ /, ""));
        return;
      }
      const colon = line.indexOf(":");
      const field = colon < 0 ? line : line.slice(0, colon);
      let value = colon < 0 ? "" : line.slice(colon + 1);
      if (value.startsWith(" ")) {
        value = value.slice(1);
      }
      if (field === "data") {
        fields.data.push(value);
        recognized = true;
      } else if (field === "event") {
        fields.event = value || "message";
        recognized = true;
      } else if (field === "id") {
        fields.id = value;
        recognized = true;
      } else if (field === "retry") {
        const retry = Number.parseInt(value, 10);
        if (Number.isFinite(retry)) {
          fields.retry = retry;
        }
        recognized = true;
      }
    });

    comments.forEach(comment => {
      handlers.onComment?.({ comment, receivedAt, raw });
    });

    if (!recognized && comments.length > 0) {
      return;
    }

    const data = fields.data.join("\n");
    const parseWarning =
      fields.data.length === 0
        ? recognized
          ? "SSE 事件不包含 data 字段"
          : "空的 SSE 事件"
        : parseJsonWarning(data);
    sequence += 1;
    handlers.onEvent?.({
      sequence,
      event: fields.event,
      id: fields.id,
      retry: fields.retry,
      data,
      raw,
      receivedAt,
      parseWarning
    });
  }

  function consume(final: boolean): void {
    let match = EVENT_SEPARATOR.exec(buffer);
    while (match) {
      const raw = buffer.slice(0, match.index);
      buffer = buffer.slice(match.index + match[0].length);
      processBlock(raw, Date.now());
      match = EVENT_SEPARATOR.exec(buffer);
    }
    if (final && buffer.length > 0) {
      const raw = buffer;
      buffer = "";
      if (raw.trim().length > 0) {
        processBlock(raw, Date.now());
      }
    }
  }

  return {
    feed(textChunk: unknown): void {
      if (textChunk == null || textChunk === "") {
        return;
      }
      let text = String(textChunk);
      if (!started) {
        text = text.replace(/^\uFEFF/, "");
        started = true;
      }
      buffer += text;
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
