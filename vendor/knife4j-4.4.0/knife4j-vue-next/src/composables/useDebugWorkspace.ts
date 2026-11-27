import { computed, onBeforeUnmount, reactive, ref, shallowRef, watch } from "vue";
import type {
  OpenApiDocument,
  OperationRecord
} from "../types/openapi";
import { parameterExample, schemaExample } from "../core/schema";
import { buildCurl, buildDebugRequest, buildFetchSnippet } from "../core/request";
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
      return;
    }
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
  }

  watch(operation, initialize, { immediate: true });
  watch(document, initialize);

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

  onBeforeUnmount(() => {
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
    resetResult
  };
}
