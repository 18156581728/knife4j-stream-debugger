import type {
  ApiGroup,
  HttpMethod,
  OpenApiDocument,
  OpenApiMediaType,
  OpenApiOperation,
  OpenApiParameter,
  OpenApiRequestBody,
  OpenApiResponse,
  OperationRecord,
  ParameterRecord,
  ResponseRecord
} from "../types/openapi";
import { buildRequestExample, buildResponseExample } from "../core/examples";
import {
  getStreamKindByMediaType,
  normalizeMediaType
} from "../core/stream/StreamDetector";
import { parameterExample, resolveRef, typeLabel } from "../core/schema";

interface SwaggerConfig {
  url?: string;
  urls?: Array<{ url: string; name?: string }>;
  [key: string]: unknown;
}

const METHODS: HttpMethod[] = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
  "TRACE"
];

function appBase(): string {
  return window.location.pathname.replace(/[^/]*$/, "");
}

function resolveEndpoint(url: string): string {
  if (/^https?:\/\//i.test(url)) {
    return url;
  }
  const base = appBase();
  if (url.startsWith(base)) {
    return url;
  }
  return `${base}${url.replace(/^\/+/, "")}`;
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    cache: "no-cache"
  });
  if (!response.ok) {
    throw new Error(`加载 OpenAPI 失败：HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

function normalizeParameters(
  document: OpenApiDocument,
  method: HttpMethod,
  path: string,
  parameters: OpenApiParameter[]
): ParameterRecord[] {
  return parameters
    .map(parameter => resolveRef<OpenApiParameter>(parameter, document))
    .filter((parameter): parameter is OpenApiParameter => Boolean(parameter?.name))
    .map((parameter, index) => {
      const schema = resolveRef(parameter.schema, document) || parameter.schema || {};
      return {
        id: `${method}:${path}:${parameter.in}:${parameter.name}:${index}`,
        name: parameter.name || "",
        in: parameter.in || "query",
        required: Boolean(parameter.required) || parameter.in === "path",
        description: parameter.description || "",
        deprecated: Boolean(parameter.deprecated),
        schema,
        example: parameter.example,
        typeLabel: typeLabel(schema)
      };
    });
}

function firstMediaExample(
  document: OpenApiDocument,
  media: OpenApiMediaType | undefined
): unknown {
  if (!media) {
    return null;
  }
  if (media.example !== undefined) {
    return media.example;
  }
  const named = media.examples ? Object.values(media.examples)[0] : null;
  if (named && named.value !== undefined) {
    return named.value;
  }
  return null;
}

function normalizeResponses(
  document: OpenApiDocument,
  responses: Record<string, OpenApiResponse> | undefined
): ResponseRecord[] {
  return Object.entries(responses || {}).map(([status, rawResponse]) => {
    const response =
      resolveRef<OpenApiResponse>(rawResponse, document) || rawResponse;
    const content = (response.content || {}) as Record<string, OpenApiMediaType>;
    const mediaTypes = Object.keys(content).map(normalizeMediaType);
    const primary = content[Object.keys(content)[0] || ""];
    return {
      status,
      description: response.description || "",
      mediaTypes,
      schema: resolveRef(primary?.schema, document) || primary?.schema || null,
      example: firstMediaExample(document, primary),
      raw: response
    };
  });
}

function normalizeOperation(
  document: OpenApiDocument,
  groupId: string,
  path: string,
  method: HttpMethod,
  operation: OpenApiOperation,
  pathParameters: OpenApiParameter[],
  tag: string
): OperationRecord {
  const requestBody =
    resolveRef<OpenApiRequestBody>(operation.requestBody, document) ||
    operation.requestBody ||
    null;
  const requestContent = (requestBody?.content || {}) as Record<
    string,
    OpenApiMediaType
  >;
  const requestMediaTypes = Object.keys(requestContent).map(normalizeMediaType);
  const firstRequestMedia = requestContent[Object.keys(requestContent)[0] || ""];
  const responses = normalizeResponses(document, operation.responses);
  const produces = [...new Set(responses.flatMap(response => response.mediaTypes))];
  const streamKind =
    produces.map(getStreamKindByMediaType).find(Boolean) ||
    getStreamKindByMediaType(produces[0]);
  const base: OperationRecord = {
    id: `${groupId}:${tag}:${method}:${path}:${operation.operationId || ""}`,
    groupId,
    tag,
    method,
    path,
    summary: operation.summary || operation.operationId || `${method} ${path}`,
    description: operation.description || "",
    operationId: operation.operationId || `${method}_${path}`,
    deprecated: Boolean(operation.deprecated),
    author: String(operation["x-author"] || ""),
    parameters: normalizeParameters(document, method, path, [
      ...pathParameters,
      ...(operation.parameters || [])
    ]),
    requestBody,
    requestMediaTypes,
    requestSchema: resolveRef(firstRequestMedia?.schema, document) || null,
    responses,
    produces,
    streamFlag: operation["x-knife4j-stream"] === true,
    streamKind,
    security: operation.security || [],
    raw: operation,
    requestExample: "",
    responseExample: ""
  };
  base.requestExample = buildRequestExample(base, document);
  base.responseExample = buildResponseExample(base, document);
  return base;
}

function normalizeDocument(
  raw: OpenApiDocument,
  group: { id: string; name: string; url: string }
): ApiGroup {
  const document = raw || {};
  const declaredTagOrder = (document.tags || [])
    .map(tag => tag.name)
    .filter((name): name is string => Boolean(name));
  const operations: OperationRecord[] = [];
  const discoveredTags: string[] = [];

  Object.entries(document.paths || {}).forEach(([path, pathItem]) => {
    const pathParameters = pathItem.parameters || [];
    METHODS.forEach(method => {
      const operation = pathItem[method.toLowerCase() as keyof typeof pathItem] as
        | OpenApiOperation
        | undefined;
      if (!operation) {
        return;
      }
      const tags = operation.tags?.length ? operation.tags : [group.name];
      tags.forEach(tag => {
        discoveredTags.push(tag);
        operations.push(
          normalizeOperation(
            document,
            group.id,
            path,
            method,
            operation,
            pathParameters,
            tag
          )
        );
      });
    });
  });

  const tagNames = [
    ...declaredTagOrder,
    ...discoveredTags.filter(tag => !declaredTagOrder.includes(tag)),
    ...discoveredTags
  ].filter((tag, index, all) => all.indexOf(tag) === index);
  const tags = tagNames.map(tag => ({
    id: `${group.id}:${tag}`,
    name: tag,
    description:
      document.tags?.find(item => item.name === tag)?.description || "",
    operations: operations.filter(operation => operation.tag === tag)
  }));

  return {
    ...group,
    description: document.info?.description || "",
    document,
    operations,
    tags
  };
}

export interface ApiCatalog {
  title: string;
  version: string;
  groups: ApiGroup[];
}

export async function loadApiCatalog(): Promise<ApiCatalog> {
  const configUrl = resolveEndpoint("v3/api-docs/swagger-config");
  let config: SwaggerConfig;
  try {
    config = await fetchJson<SwaggerConfig>(configUrl);
  } catch {
    config = {
      url: resolveEndpoint("v3/api-docs")
    };
  }

  const entries =
    config.urls?.length
      ? config.urls
      : [
          {
            url: config.url || resolveEndpoint("v3/api-docs"),
            name: "默认分组"
          }
        ];

  const groups = await Promise.all(
    entries.map(async (entry, index) => {
      const url = resolveEndpoint(entry.url);
      const document = await fetchJson<OpenApiDocument>(url);
      const rawName = entry.name || document.info?.title || `分组 ${index + 1}`;
      const name =
        rawName === "OpenAPI definition" ? "默认分组" : rawName;
      return normalizeDocument(document, {
        id: `group-${index}-${name}`,
        name,
        url
      });
    })
  );

  const firstDocument = groups[0]?.document;
  return {
    title:
      firstDocument?.info?.title === "OpenAPI definition"
        ? "API 工作台"
        : firstDocument?.info?.title || "API 工作台",
    version: firstDocument?.info?.version || "v0",
    groups
  };
}
