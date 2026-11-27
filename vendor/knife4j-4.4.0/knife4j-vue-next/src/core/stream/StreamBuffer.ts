import type { SseEvent } from "./SseParser";
import type { LineEvent } from "./LineStreamParser";

export type DebugStreamEvent = SseEvent | LineEvent;

const DEFAULT_EVENT_LIMIT = 10_000;
const DEFAULT_DATA_LIMIT = 10 * 1024 * 1024;

export class StreamBuffer {
  private eventLimit: number;
  private dataLimit: number;
  private rawText = "";
  private events: DebugStreamEvent[] = [];
  private totalEvents = 0;
  private receivedChars = 0;
  private receivedBytes = 0;
  private truncated = false;

  constructor(eventLimit = DEFAULT_EVENT_LIMIT, dataLimit = DEFAULT_DATA_LIMIT) {
    this.eventLimit = eventLimit;
    this.dataLimit = dataLimit;
  }

  appendText(text: unknown, byteLength = 0): void {
    const value = String(text || "");
    this.receivedChars += value.length;
    this.receivedBytes += Number(byteLength || 0);
    const remaining = this.dataLimit - this.rawText.length;
    if (remaining <= 0) {
      this.truncated = this.truncated || value.length > 0;
      return;
    }
    if (value.length > remaining) {
      this.rawText += value.slice(0, remaining);
      this.truncated = true;
    } else {
      this.rawText += value;
    }
  }

  appendEvent(event: DebugStreamEvent): void {
    this.totalEvents += 1;
    if (this.events.length >= this.eventLimit) {
      this.truncated = true;
      return;
    }
    const eventSize = JSON.stringify(event).length;
    if (this.eventSize() + eventSize > this.dataLimit) {
      this.truncated = true;
      return;
    }
    this.events.push(event);
  }

  private eventSize(): number {
    return this.events.reduce((sum, item) => sum + JSON.stringify(item).length, 0);
  }

  snapshot() {
    return {
      rawText: this.rawText,
      events: this.events.slice(),
      eventCount: this.totalEvents,
      receivedChars: this.receivedChars,
      receivedBytes: this.receivedBytes,
      truncated: this.truncated
    };
  }

  reset(): void {
    this.rawText = "";
    this.events = [];
    this.totalEvents = 0;
    this.receivedChars = 0;
    this.receivedBytes = 0;
    this.truncated = false;
  }
}
