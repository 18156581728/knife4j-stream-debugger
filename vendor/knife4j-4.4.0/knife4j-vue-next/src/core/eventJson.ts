export interface ParsedEventJson {
  formatted: string;
  value: unknown;
}

export function parseEventJson(data: unknown): ParsedEventJson | null {
  if (data == null) {
    return null;
  }
  if (typeof data === "object") {
    return {
      formatted: JSON.stringify(data, null, 2),
      value: data
    };
  }
  if (typeof data !== "string") {
    return null;
  }

  const trimmed = data.trim();
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
    return null;
  }
  try {
    const value = JSON.parse(trimmed) as unknown;
    return {
      formatted: JSON.stringify(value, null, 2),
      value
    };
  } catch {
    return null;
  }
}

export function rawEventData(data: unknown): string {
  if (data == null) {
    return "";
  }
  if (typeof data === "object") {
    return JSON.stringify(data);
  }
  return String(data);
}
