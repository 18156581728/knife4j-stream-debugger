import type { StreamKind } from "../../types/openapi";

const STREAM_MEDIA_TYPES: Record<string, StreamKind> = {
  "text/event-stream": "sse",
  "application/x-ndjson": "ndjson",
  "application/ndjson": "ndjson",
  "application/json-seq": "json-seq",
  "application/stream+json": "ndjson"
};

export interface StreamDetection {
  enabled: boolean;
  kind: StreamKind | null;
  mediaType: string;
  source: "openapi" | "response" | "manual" | "extension" | null;
}

export function normalizeMediaType(mediaType: unknown): string {
  if (mediaType == null) {
    return "";
  }
  return String(mediaType).split(",")[0].split(";")[0].trim().toLowerCase();
}

export function getStreamKindByMediaType(mediaType: unknown): StreamKind | null {
  return STREAM_MEDIA_TYPES[normalizeMediaType(mediaType)] || null;
}

export function isStreamingMediaType(mediaType: unknown): boolean {
  return getStreamKindByMediaType(mediaType) != null;
}

export function detectStream(options: {
  mediaTypes?: string[];
  responseContentType?: string;
  streamFlag?: boolean;
  manual?: boolean | null;
}): StreamDetection {
  if (options.manual === false) {
    const contentType = normalizeMediaType(options.responseContentType);
    return {
      enabled: false,
      kind: getStreamKindByMediaType(contentType),
      mediaType: contentType,
      source: "manual"
    };
  }

  for (const mediaType of options.mediaTypes || []) {
    const kind = getStreamKindByMediaType(mediaType);
    if (kind) {
      return {
        enabled: true,
        kind,
        mediaType: normalizeMediaType(mediaType),
        source: "openapi"
      };
    }
  }

  const responseType = normalizeMediaType(options.responseContentType);
  const responseKind = getStreamKindByMediaType(responseType);
  if (responseKind) {
    return {
      enabled: true,
      kind: responseKind,
      mediaType: responseType,
      source: "response"
    };
  }

  if (options.manual === true || options.streamFlag === true) {
    return {
      enabled: true,
      kind: "text",
      mediaType: responseType || "*/*",
      source: options.manual === true ? "manual" : "extension"
    };
  }

  return {
    enabled: false,
    kind: null,
    mediaType: responseType,
    source: null
  };
}
