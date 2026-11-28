export type StoredStreamMode = "auto" | "on" | "off";

export interface StoredCustomHeader {
  name: string;
  value: string;
}

export interface DebugWorkspaceDraft {
  version: 1;
  path: Record<string, string>;
  query: Record<string, string>;
  header: Record<string, string>;
  cookie: Record<string, string>;
  customHeaders: StoredCustomHeader[];
  body: string;
  bodyMediaType: string;
  streamMode: StoredStreamMode;
  idleTimeout: number;
}

const STORAGE_PREFIX = "knife4j.debugWorkspace.v2:";
const LEGACY_STORAGE_PREFIX = "knife4j.debugWorkspace.v1:";

function getLocalStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readStringRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string"
    )
  );
}

function readCustomHeaders(value: unknown): StoredCustomHeader[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === "object" && !Array.isArray(item)
    )
    .map(item => ({
      name: typeof item.name === "string" ? item.name : "",
      value: typeof item.value === "string" ? item.value : ""
    }));
}

function readStreamMode(value: unknown): StoredStreamMode {
  return value === "on" || value === "off" ? value : "auto";
}

export function parseDebugWorkspaceDraft(raw: string): DebugWorkspaceDraft | null {
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (!value || value.version !== 1) {
      return null;
    }
    return {
      version: 1,
      path: readStringRecord(value.path),
      query: readStringRecord(value.query),
      header: readStringRecord(value.header),
      cookie: readStringRecord(value.cookie),
      customHeaders: readCustomHeaders(value.customHeaders),
      body: typeof value.body === "string" ? value.body : "",
      bodyMediaType:
        typeof value.bodyMediaType === "string" ? value.bodyMediaType : "",
      streamMode: readStreamMode(value.streamMode),
      idleTimeout:
        typeof value.idleTimeout === "number" &&
        Number.isFinite(value.idleTimeout) &&
        value.idleTimeout >= 0
          ? value.idleTimeout
          : 60_000
    };
  } catch {
    return null;
  }
}

export function readDebugWorkspaceDraft(
  operationId: string
): DebugWorkspaceDraft | null {
  const storage = getLocalStorage();
  if (!storage) {
    return null;
  }
  try {
    const raw = storage.getItem(`${STORAGE_PREFIX}${operationId}`);
    if (raw) {
      return parseDebugWorkspaceDraft(raw);
    }
    const legacyRaw = window.sessionStorage.getItem(
      `${LEGACY_STORAGE_PREFIX}${operationId}`
    );
    const legacyDraft = legacyRaw
      ? parseDebugWorkspaceDraft(legacyRaw)
      : null;
    if (legacyDraft) {
      storage.setItem(
        `${STORAGE_PREFIX}${operationId}`,
        JSON.stringify(legacyDraft)
      );
      window.sessionStorage.removeItem(
        `${LEGACY_STORAGE_PREFIX}${operationId}`
      );
    }
    return legacyDraft;
  } catch {
    return null;
  }
}

export function writeDebugWorkspaceDraft(
  operationId: string,
  draft: DebugWorkspaceDraft
): void {
  const storage = getLocalStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(`${STORAGE_PREFIX}${operationId}`, JSON.stringify(draft));
  } catch {
    // A full or disabled local storage should not block API debugging.
  }
}

export function removeDebugWorkspaceDraft(operationId: string): void {
  const storage = getLocalStorage();
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(`${STORAGE_PREFIX}${operationId}`);
  } catch {
    // Ignore storage failures; the in-memory workspace is still reset.
  }
}
