import type { FetchRequest } from "../request";
import type { StreamKind } from "../../types/openapi";
import { detectStream, normalizeMediaType, type StreamDetection } from "./StreamDetector";
import { StreamSession, type StreamSnapshot } from "./StreamSession";

export interface PlainResponse {
  kind: "response";
  status: number;
  statusText: string;
  mediaType: string;
  headers: Record<string, string>;
  elapsed: number;
  size: number;
  text: string;
  binary: boolean;
  objectUrl?: string;
  downloadName?: string;
  warning?: string;
}

export interface DebugError {
  kind: "error";
  message: string;
  name?: string;
  status?: number;
  elapsed: number;
}

export interface DebugTransportOptions {
  connectTimeout?: number;
  firstByteTimeout?: number;
  idleTimeout?: number;
  updateInterval?: number;
  onSession?: (snapshot: StreamSnapshot) => void;
  onResponse?: (response: PlainResponse) => void;
  onError?: (error: DebugError) => void;
  onComplete?: (snapshot: StreamSnapshot) => void;
  onCancel?: () => void;
}

export interface RequestDetection {
  mediaTypes: string[];
  streamFlag: boolean;
  manual: boolean | null;
  kind: StreamKind | null;
}

function headersToObject(headers: Headers): Record<string, string> {
  const result: Record<string, string> = {};
  headers.forEach((value, key) => {
    result[key] = value;
  });
  return result;
}

function parseDownloadName(headers: Headers): string | undefined {
  const disposition = headers.get("content-disposition") || "";
  const utf8 = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8) {
    try {
      return decodeURIComponent(utf8[1]);
    } catch {
      return utf8[1];
    }
  }
  const plain = disposition.match(/filename="?([^";]+)"?/i);
  return plain?.[1];
}

function isBinaryResponse(response: Response, mediaType: string): boolean {
  const disposition = response.headers.get("content-disposition") || "";
  if (/attachment/i.test(disposition)) {
    return true;
  }
  return (
    mediaType.startsWith("image/") ||
    mediaType.startsWith("audio/") ||
    mediaType.startsWith("video/") ||
    mediaType === "application/octet-stream" ||
    mediaType === "application/pdf" ||
    mediaType.includes("zip")
  );
}

export class DebugTransport {
  private controller: AbortController | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private session: StreamSession | null = null;
  private abortReason: "cancel" | "connect" | "first-byte" | "idle" | null = null;
  private connectTimer: ReturnType<typeof setTimeout> | null = null;
  private firstByteTimer: ReturnType<typeof setTimeout> | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private updateTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingUpdate = false;
  private startedAt = 0;
  private options: Required<
    Pick<
      DebugTransportOptions,
      "connectTimeout" | "firstByteTimeout" | "idleTimeout" | "updateInterval"
    >
  >;

  constructor(private callbacks: DebugTransportOptions = {}) {
    this.options = {
      connectTimeout: callbacks.connectTimeout ?? 30_000,
      firstByteTimeout: callbacks.firstByteTimeout ?? 30_000,
      idleTimeout: callbacks.idleTimeout ?? 60_000,
      updateInterval: callbacks.updateInterval ?? 50
    };
  }

  async start(
    request: FetchRequest,
    detection: RequestDetection
  ): Promise<void> {
    this.startedAt = performance.now();
    this.controller = new AbortController();
    this.session = new StreamSession({
      kind: detection.kind || "text",
      source: detection.manual === true ? "manual" : null
    });
    this.session.begin();
    this.emitSession();
    this.connectTimer = setTimeout(() => {
      this.abortReason = "connect";
      this.session?.timeout("建连");
      this.emitSession(true);
      this.controller?.abort();
    }, this.options.connectTimeout);

    try {
      const response = await fetch(request.url, {
        method: request.method,
        headers: request.headers,
        body: request.body,
        credentials: request.credentials,
        signal: this.controller.signal
      });
      this.clearTimer("connectTimer");
      await this.handleResponse(response, detection);
    } catch (error) {
      this.handleFailure(error);
    } finally {
      this.cleanup();
    }
  }

  private async handleResponse(
    response: Response,
    detection: RequestDetection
  ): Promise<void> {
    const headers = headersToObject(response.headers);
    const mediaType = normalizeMediaType(headers["content-type"]);
    const actual = detectStream({
      mediaTypes: detection.mediaTypes,
      responseContentType: mediaType,
      streamFlag: detection.streamFlag,
      manual: detection.manual
    });

    if (!actual.enabled) {
      await this.readPlainResponse(response, headers, mediaType);
      return;
    }
    await this.readStream(response, headers, mediaType, actual);
  }

  private async readPlainResponse(
    response: Response,
    headers: Record<string, string>,
    mediaType: string
  ): Promise<void> {
    if (isBinaryResponse(response, mediaType)) {
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      this.callbacks.onResponse?.({
        kind: "response",
        status: response.status,
        statusText: response.statusText,
        mediaType,
        headers,
        elapsed: Math.round(performance.now() - this.startedAt),
        size: blob.size,
        text: "",
        binary: true,
        objectUrl,
        downloadName: parseDownloadName(response.headers) || "response.bin"
      });
      return;
    }

    const text = await response.text();
    this.callbacks.onResponse?.({
      kind: "response",
      status: response.status,
      statusText: response.statusText,
      mediaType,
      headers,
      elapsed: Math.round(performance.now() - this.startedAt),
      size: new Blob([text]).size,
      text,
      binary: false
    });
  }

  private async readStream(
    response: Response,
    headers: Record<string, string>,
    mediaType: string,
    detection: StreamDetection
  ): Promise<void> {
    if (!this.session) {
      return;
    }
    if (!detection.kind) {
      await this.readPlainResponse(response, headers, mediaType);
      return;
    }
    this.session.opened({
      httpStatus: response.status,
      contentType: mediaType,
      headers,
      kind: detection.kind,
      source: detection.source
    });
    this.emitSession(true);

    if (!response.body?.getReader) {
      const text = await response.text();
      this.session.fail("当前浏览器不支持 ReadableStream，已退回完整响应展示");
      this.emitSession(true);
      this.callbacks.onResponse?.({
        kind: "response",
        status: response.status,
        statusText: response.statusText,
        mediaType,
        headers,
        elapsed: Math.round(performance.now() - this.startedAt),
        size: new Blob([text]).size,
        text,
        binary: false,
        warning: "当前浏览器不支持 ReadableStream，已退回完整响应展示"
      });
      return;
    }

    this.firstByteTimer = setTimeout(() => {
      this.abortReason = "first-byte";
      this.session?.timeout("首包");
      this.emitSession(true);
      this.controller?.abort();
    }, this.options.firstByteTimeout);

    this.reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    while (true) {
      const result = await this.reader.read();
      if (result.done) {
        break;
      }
      this.clearTimer("firstByteTimer");
      this.resetIdleTimer();
      const text = decoder.decode(result.value, { stream: true });
      if (text) {
        this.session.feed(text, result.value.byteLength);
        this.scheduleSessionUpdate();
      }
    }

    const tail = decoder.decode();
    if (tail) {
      this.session.feed(tail, 0);
    }
    this.clearTimer("idleTimer");
    if (!response.ok) {
      this.session.fail(
        `HTTP ${response.status} ${response.statusText || ""}`.trim(),
        { name: "HttpError" }
      );
      this.emitSession(true);
      return;
    }
    this.session.finish();
    const snapshot = this.session.snapshot();
    this.callbacks.onSession?.(snapshot);
    this.callbacks.onComplete?.(snapshot);
  }

  private scheduleSessionUpdate(immediate = false): void {
    if (!this.session) {
      return;
    }
    if (immediate) {
      this.pendingUpdate = false;
      if (this.updateTimer) {
        clearTimeout(this.updateTimer);
        this.updateTimer = null;
      }
      this.emitSession();
      return;
    }
    if (this.pendingUpdate) {
      return;
    }
    this.pendingUpdate = true;
    this.updateTimer = setTimeout(() => {
      this.pendingUpdate = false;
      this.updateTimer = null;
      this.emitSession();
    }, this.options.updateInterval);
  }

  private emitSession(immediate = false): void {
    if (!this.session) {
      return;
    }
    if (immediate) {
      this.scheduleSessionUpdate(true);
      return;
    }
    this.callbacks.onSession?.(this.session.snapshot());
  }

  private resetIdleTimer(): void {
    this.clearTimer("idleTimer");
    if (this.options.idleTimeout > 0) {
      this.idleTimer = setTimeout(() => {
        this.abortReason = "idle";
        this.session?.timeout("空闲");
        this.emitSession(true);
        this.controller?.abort();
      }, this.options.idleTimeout);
    }
  }

  private handleFailure(error: unknown): void {
    if (this.abortReason === "cancel") {
      this.callbacks.onCancel?.();
      return;
    }
    if (this.session && ["connect", "first-byte", "idle"].includes(this.abortReason || "")) {
      this.emitSession(true);
      return;
    }
    if (error instanceof DOMException && error.name === "AbortError") {
      this.callbacks.onCancel?.();
      return;
    }
    const message = error instanceof Error ? error.message : "请求失败";
    this.session?.fail(message, {
      name: error instanceof Error ? error.name : undefined
    });
    this.emitSession(true);
    this.callbacks.onError?.({
      kind: "error",
      message,
      name: error instanceof Error ? error.name : undefined,
      elapsed: Math.round(performance.now() - this.startedAt)
    });
  }

  cancel(): void {
    if (!this.controller) {
      return;
    }
    this.abortReason = "cancel";
    if (this.session && !["completed", "cancelled", "error", "timeout"].includes(this.session.phase)) {
      this.session.cancel();
      this.emitSession(true);
    }
    this.reader?.cancel().catch(() => undefined);
    this.controller.abort();
  }

  private clearTimer(name: "connectTimer" | "firstByteTimer" | "idleTimer"): void {
    const timer = this[name];
    if (timer) {
      clearTimeout(timer);
      this[name] = null;
    }
  }

  private cleanup(): void {
    this.clearTimer("connectTimer");
    this.clearTimer("firstByteTimer");
    this.clearTimer("idleTimer");
    if (this.updateTimer) {
      clearTimeout(this.updateTimer);
      this.updateTimer = null;
    }
    this.reader?.releaseLock?.();
    this.reader = null;
  }
}
