import {
  computed,
  nextTick,
  onBeforeUnmount,
  reactive,
  ref,
  shallowRef,
  watch
} from "vue";
import type {
  OpenApiDocument,
  OperationRecord
} from "../types/openapi";
import { parameterExample, schemaExample } from "../core/schema";
import { buildCurl, buildDebugRequest, buildFetchSnippet } from "../core/request";
import {
  readDebugWorkspaceDraft,
  removeDebugWorkspaceDraft,
  writeDebugWorkspaceDraft,
  type DebugWorkspaceDraft
} from "../core/workspaceDraft";
import {
  DebugTransport,
  type DebugError,
  type PlainResponse
} from "../core/stream/DebugTransport";
import type { StreamSnapshot } from "../core/stream/StreamSession";

export type StreamMode = "auto" | "on" | "off";

export interface CustomHeaderRow {
  id: number;
  name: string;
  value: string;
}

export function createDebugWorkspace(
  operation: () => OperationRecord | undefined,
  document: () => OpenApiDocument | undefined,
  globalHeaders: () => Record<string, string>
) {
  const pathValues = reactive<Record<string, string>>({});
  const queryValues = reactive<Record<string, string>>({});
  const headerValues = reactive<Record<string, string>>({});
  const cookieValues = reactive<Record<string, string>>({});
  const customHeaders = ref<CustomHeaderRow[]>([]);
  const body = ref("");
  const bodyMediaType = ref("");
  const streamMode = ref<StreamMode>("auto");
  const idleTimeout = ref(60_000);
  const sending = ref(false);
  const plainResponse = shallowRef<PlainResponse | null>(null);
  const streamSnapshot = shallowRef<StreamSnapshot | null>(null);
  const error = shallowRef<DebugError | null>(null);
  const hasSent = ref(false);
  let transport: DebugTransport | null = null;
  let previousObjectUrl: string | undefined;
  let nextCustomHeaderId = 1;
  let activeOperationId = "";
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let suppressPersistence = false;

  const SAVE_DEBOUNCE_MS = 200;

  function clearRecord(target: Record<string, string>): void {
    Object.keys(target).forEach(key => delete target[key]);
  }

  function resetResult(): void {
    if (previousObjectUrl) {
      URL.revokeObjectURL(previousObjectUrl);
      previousObjectUrl = undefined;
    }
    plainResponse.value = null;
    streamSnapshot.value = null;
    error.value = null;
    hasSent.value = false;
  }

  function restoreRecord(
    target: Record<string, string>,
    saved: Record<string, string>
  ): void {
    Object.entries(saved).forEach(([key, value]) => {
      if (Object.prototype.hasOwnProperty.call(target, key)) {
        target[key] = value;
      }
    });
  }

  function restoreDraft(draft: DebugWorkspaceDraft): void {
    restoreRecord(pathValues, draft.path);
    restoreRecord(queryValues, draft.query);
    restoreRecord(headerValues, draft.header);
    restoreRecord(cookieValues, draft.cookie);
    customHeaders.value = draft.customHeaders.map(row => ({
      id: nextCustomHeaderId++,
      name: row.name,
      value: row.value
    }));
    body.value = draft.body;
    if (
      draft.bodyMediaType &&
      (operation()?.requestMediaTypes.includes(draft.bodyMediaType) ?? false)
    ) {
      bodyMediaType.value = draft.bodyMediaType;
    }
    streamMode.value = draft.streamMode;
    idleTimeout.value = draft.idleTimeout;
  }

  function initialize(): void {
    transport?.cancel();
    transport = null;
    sending.value = false;
    clearRecord(pathValues);
    clearRecord(queryValues);
    clearRecord(headerValues);
    clearRecord(cookieValues);
    customHeaders.value = [];
    nextCustomHeaderId = 1;
    body.value = "";
    bodyMediaType.value = "";
    streamMode.value = "auto";
    resetResult();

    const current = operation();
    const currentDocument = document();
    if (!current || !currentDocument) {
      activeOperationId = "";
      return;
    }
    activeOperationId = current.id;
    current.parameters.forEach(parameter => {
      const example = parameterExample(parameter, currentDocument);
      const value =
        parameter.in === "header" && !parameter.required && parameter.example == null
          ? ""
          : example == null
            ? ""
            : String(example);
      if (parameter.in === "path") {
        pathValues[parameter.name] = value;
      } else if (parameter.in === "query") {
        queryValues[parameter.name] = value;
      } else if (parameter.in === "header") {
        headerValues[parameter.name] = value;
      } else if (parameter.in === "cookie") {
        cookieValues[parameter.name] = value;
      }
    });
    bodyMediaType.value = current.requestMediaTypes[0] || "";
    const media = current.requestBody?.content?.[bodyMediaType.value];
    if (media) {
      const example = schemaExample(media.schema, currentDocument);
      body.value = example == null ? "" : JSON.stringify(example, null, 2);
    }
    const draft = readDebugWorkspaceDraft(current.id);
    if (draft) {
      restoreDraft(draft);
    }
  }

  function buildDraft(): DebugWorkspaceDraft {
    return {
      version: 1,
      path: { ...pathValues },
      query: { ...queryValues },
      header: { ...headerValues },
      cookie: { ...cookieValues },
      customHeaders: customHeaders.value.map(row => ({
        name: row.name,
        value: row.value
      })),
      body: body.value,
      bodyMediaType: bodyMediaType.value,
      streamMode: streamMode.value,
      idleTimeout: idleTimeout.value
    };
  }

  function saveNow(operationId = activeOperationId): void {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = undefined;
    }
    if (!operationId || suppressPersistence) {
      return;
    }
    writeDebugWorkspaceDraft(operationId, buildDraft());
  }

  function scheduleSave(): void {
    if (!activeOperationId || suppressPersistence) {
      return;
    }
    if (saveTimer) {
      clearTimeout(saveTimer);
    }
    saveTimer = setTimeout(() => {
      saveTimer = undefined;
      saveNow();
    }, SAVE_DEBOUNCE_MS);
  }

  watch(
    operation,
    (_current, previous) => {
      if (previous?.id) {
        saveNow(previous.id);
      }
      initialize();
    },
    { immediate: true }
  );
  watch(document, () => {
    saveNow();
    initialize();
  });

  const request = computed(() => {
    const current = operation();
    if (!current) {
      return null;
    }
    return buildDebugRequest(current, {
      path: { ...pathValues },
      query: { ...queryValues },
      header: {
        ...headerValues,
        ...Object.fromEntries(
          customHeaders.value
            .filter(row => row.name.trim())
            .map(row => [row.name.trim(), row.value])
        )
      },
      cookie: { ...cookieValues },
      body: body.value,
      bodyMediaType: bodyMediaType.value,
      globalHeaders: globalHeaders()
    });
  });

  const curl = computed(() => (request.value ? buildCurl(request.value) : ""));
  const fetchSnippet = computed(() =>
    request.value ? buildFetchSnippet(request.value) : ""
  );

  function addCustomHeader(name = "", value = ""): void {
    customHeaders.value = [
      ...customHeaders.value,
      {
        id: nextCustomHeaderId++,
        name,
        value
      }
    ];
  }

  function removeCustomHeader(id: number): void {
    customHeaders.value = customHeaders.value.filter(row => row.id !== id);
  }

  async function send(): Promise<void> {
    const current = operation();
    const requestValue = request.value;
    if (!current || !requestValue) {
      return;
    }
    transport?.cancel();
    resetResult();
    sending.value = true;
    hasSent.value = true;

    const manual =
      streamMode.value === "on" ? true : streamMode.value === "off" ? false : null;
    transport = new DebugTransport({
      idleTimeout: idleTimeout.value,
      onSession(snapshot) {
        streamSnapshot.value = snapshot;
        if (["completed", "cancelled", "error", "timeout"].includes(snapshot.phase)) {
          sending.value = false;
        }
      },
      onResponse(response) {
        plainResponse.value = response;
        streamSnapshot.value = null;
        previousObjectUrl = response.objectUrl;
        sending.value = false;
      },
      onError(debugError) {
        error.value = debugError;
        sending.value = false;
      },
      onComplete() {
        sending.value = false;
      },
      onCancel() {
        sending.value = false;
      }
    });

    await transport.start(requestValue, {
      mediaTypes: current.produces,
      streamFlag: current.streamFlag,
      manual,
      kind: current.streamKind
    });
  }

  function stop(): void {
    transport?.cancel();
    sending.value = false;
  }

  function clear(): void {
    transport?.cancel();
    transport = null;
    sending.value = false;
    resetResult();
  }

  function resetRequest(): void {
    if (activeOperationId) {
      removeDebugWorkspaceDraft(activeOperationId);
    }
    suppressPersistence = true;
    initialize();
    void nextTick(() => {
      suppressPersistence = false;
    });
  }

  watch(
    [
      pathValues,
      queryValues,
      headerValues,
      cookieValues,
      customHeaders,
      body,
      bodyMediaType,
      streamMode,
      idleTimeout
    ],
    scheduleSave,
    { deep: true }
  );

  function flushBeforeUnload(): void {
    saveNow();
  }

  window.addEventListener("beforeunload", flushBeforeUnload);

  onBeforeUnmount(() => {
    window.removeEventListener("beforeunload", flushBeforeUnload);
    saveNow();
    transport?.cancel();
    if (previousObjectUrl) {
      URL.revokeObjectURL(previousObjectUrl);
    }
  });

  return {
    pathValues,
    queryValues,
    headerValues,
    cookieValues,
    customHeaders,
    body,
    bodyMediaType,
    streamMode,
    idleTimeout,
    sending,
    plainResponse,
    streamSnapshot,
    error,
    hasSent,
    request,
    curl,
    fetchSnippet,
    addCustomHeader,
    removeCustomHeader,
    send,
    stop,
    clear,
    resetRequest,
    resetResult
  };
}
