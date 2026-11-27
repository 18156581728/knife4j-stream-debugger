import type {
  OpenApiDocument,
  OpenApiMediaType,
  OperationRecord,
  ResponseRecord
} from "../types/openapi";
import { resolveRef, schemaExample } from "./schema";

function mediaExample(
  media: OpenApiMediaType | undefined,
  document: OpenApiDocument
): unknown {
  if (!media) {
    return null;
  }
  if (media.example !== undefined) {
    return media.example;
  }
  const firstNamed = media.examples ? Object.values(media.examples)[0] : null;
  if (firstNamed && firstNamed.value !== undefined) {
    return firstNamed.value;
  }
  if (firstNamed && "value" in firstNamed) {
    return firstNamed.value;
  }
  return schemaExample(resolveRef(media.schema, document), document);
}

function fenceLanguage(mediaType: string): string {
  if (mediaType.includes("json")) {
    return "json";
  }
  if (mediaType.includes("xml")) {
    return "xml";
  }
  if (mediaType.includes("html")) {
    return "html";
  }
  if (mediaType.includes("event-stream")) {
    return "text";
  }
  return "text";
}

function stringifyExample(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }
  return JSON.stringify(value, null, 2);
}

function requestBodyExample(operation: OperationRecord, document: OpenApiDocument): string {
  const mediaType =
    operation.requestMediaTypes.find(type => type.includes("json")) ||
    operation.requestMediaTypes[0];
  if (!mediaType || !operation.requestBody?.content?.[mediaType]) {
    return "";
  }
  const media = operation.requestBody.content[mediaType];
  const value = mediaExample(media, document);
  return `\`\`\`${fenceLanguage(mediaType)}\n${stringifyExample(value)}\n\`\`\``;
}

function responseValue(
  response: ResponseRecord | undefined,
  operation: OperationRecord,
  document: OpenApiDocument
): { mediaType: string; markdown: string } {
  if (!response || response.mediaTypes.length === 0) {
    return {
      mediaType: "",
      markdown: "该响应没有声明响应体。"
    };
  }
  const preferred =
    response.mediaTypes.find(type => type.includes("json")) ||
    response.mediaTypes.find(type => type.includes("event-stream")) ||
    response.mediaTypes.find(type => type.includes("ndjson")) ||
    response.mediaTypes[0];
  const raw = response.raw.content?.[preferred];
  if (operation.streamKind === "sse" || preferred.includes("event-stream")) {
    return {
      mediaType: preferred,
      markdown: [
        "```text",
        "event: message",
        "id: 1",
        "data: {\"message\":\"第一条实时事件\"}",
        "",
        "event: notice",
        "id: 2",
        "data: {\"message\":\"第二条实时事件\"}",
        "```"
      ].join("\n")
    };
  }
  if (operation.streamKind === "ndjson" || preferred.includes("ndjson")) {
    return {
      mediaType: preferred,
      markdown: [
        "```json",
        "{\"index\":1,\"message\":\"第一行\"}",
        "{\"index\":2,\"message\":\"第二行\"}",
        "```"
      ].join("\n")
    };
  }
  return {
    mediaType: preferred,
    markdown: `\`\`\`${fenceLanguage(preferred)}\n${stringifyExample(
      mediaExample(raw, document)
    )}\n\`\`\``
  };
}

export function buildRequestExample(
  operation: OperationRecord,
  document: OpenApiDocument
): string {
  const lines = [
    "### 请求示例",
    "",
    "```http",
    `${operation.method} ${operation.path}`,
    ...(operation.requestMediaTypes.length
      ? [`Content-Type: ${operation.requestMediaTypes[0]}`]
      : [])
  ];
  const parameters = operation.parameters.filter(parameter => parameter.in !== "header");
  if (parameters.length) {
    lines.push("", "| 参数 | 位置 | 示例值 |", "| --- | --- | --- |");
    parameters.forEach(parameter => {
      const example =
        parameter.example ??
        schemaExample(parameter.schema, document);
      lines.push(
        `| \`${parameter.name}\` | ${parameter.in} | \`${String(example ?? "")}\` |`
      );
    });
  }
  lines.push("```");
  const body = requestBodyExample(operation, document);
  if (body) {
    lines.push("", body);
  }
  return lines.join("\n");
}

export function buildResponseExample(
  operation: OperationRecord,
  document: OpenApiDocument
): string {
  const response =
    operation.responses.find(item => /^2\d\d$/.test(item.status)) ||
    operation.responses[0];
  const value = responseValue(response, operation, document);
  const lines = [
    `### ${response?.status || "响应"} ${response?.description || ""}`.trim(),
    ""
  ];
  if (value.mediaType) {
    lines.push(`**Content-Type:** \`${value.mediaType}\``, "");
  }
  lines.push(value.markdown);
  return lines.join("\n");
}
