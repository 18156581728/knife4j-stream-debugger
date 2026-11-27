export type HttpMethod =
  | "GET"
  | "POST"
  | "PUT"
  | "PATCH"
  | "DELETE"
  | "HEAD"
  | "OPTIONS"
  | "TRACE";

export type StreamKind = "sse" | "ndjson" | "json-seq" | "text";

export interface OpenApiSchema {
  $ref?: string;
  type?: string;
  format?: string;
  title?: string;
  description?: string;
  properties?: Record<string, OpenApiSchema>;
  items?: OpenApiSchema;
  required?: string[];
  enum?: unknown[];
  default?: unknown;
  example?: unknown;
  examples?: unknown[];
  nullable?: boolean;
  additionalProperties?: boolean | OpenApiSchema;
  allOf?: OpenApiSchema[];
  oneOf?: OpenApiSchema[];
  anyOf?: OpenApiSchema[];
  deprecated?: boolean;
  [key: string]: unknown;
}

export interface OpenApiMediaType {
  schema?: OpenApiSchema;
  example?: unknown;
  examples?: Record<string, { value?: unknown; summary?: string; description?: string }>;
  encoding?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface OpenApiParameter {
  $ref?: string;
  name?: string;
  in?: "query" | "path" | "header" | "cookie";
  description?: string;
  required?: boolean;
  deprecated?: boolean;
  schema?: OpenApiSchema;
  example?: unknown;
  examples?: Record<string, { value?: unknown }>;
  style?: string;
  explode?: boolean;
  content?: Record<string, OpenApiMediaType>;
  [key: string]: unknown;
}

export interface OpenApiRequestBody {
  $ref?: string;
  description?: string;
  required?: boolean;
  content?: Record<string, OpenApiMediaType>;
  [key: string]: unknown;
}

export interface OpenApiResponse {
  $ref?: string;
  description?: string;
  headers?: Record<string, unknown>;
  content?: Record<string, OpenApiMediaType>;
  [key: string]: unknown;
}

export interface OpenApiOperation {
  tags?: string[];
  summary?: string;
  description?: string;
  operationId?: string;
  parameters?: OpenApiParameter[];
  requestBody?: OpenApiRequestBody;
  responses?: Record<string, OpenApiResponse>;
  deprecated?: boolean;
  security?: Array<Record<string, string[]>>;
  "x-knife4j-stream"?: boolean;
  "x-author"?: string;
  "x-order"?: number;
  [key: string]: unknown;
}

export interface OpenApiPathItem {
  $ref?: string;
  parameters?: OpenApiParameter[];
  get?: OpenApiOperation;
  post?: OpenApiOperation;
  put?: OpenApiOperation;
  patch?: OpenApiOperation;
  delete?: OpenApiOperation;
  head?: OpenApiOperation;
  options?: OpenApiOperation;
  trace?: OpenApiOperation;
  [key: string]: unknown;
}

export interface OpenApiDocument {
  openapi?: string;
  swagger?: string;
  info?: {
    title?: string;
    version?: string;
    description?: string;
    [key: string]: unknown;
  };
  servers?: Array<{ url?: string; description?: string }>;
  tags?: Array<{ name?: string; description?: string }>;
  paths?: Record<string, OpenApiPathItem>;
  components?: {
    schemas?: Record<string, OpenApiSchema>;
    securitySchemes?: Record<string, Record<string, unknown>>;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface ParameterRecord {
  id: string;
  name: string;
  in: "query" | "path" | "header" | "cookie";
  required: boolean;
  description: string;
  deprecated: boolean;
  schema: OpenApiSchema;
  example: unknown;
  typeLabel: string;
}

export interface ResponseRecord {
  status: string;
  description: string;
  mediaTypes: string[];
  schema: OpenApiSchema | null;
  example: unknown;
  raw: OpenApiResponse;
}

export interface OperationRecord {
  id: string;
  groupId: string;
  tag: string;
  method: HttpMethod;
  path: string;
  summary: string;
  description: string;
  operationId: string;
  deprecated: boolean;
  author: string;
  parameters: ParameterRecord[];
  requestBody: OpenApiRequestBody | null;
  requestMediaTypes: string[];
  requestSchema: OpenApiSchema | null;
  responses: ResponseRecord[];
  produces: string[];
  streamFlag: boolean;
  streamKind: StreamKind | null;
  security: Array<Record<string, string[]>>;
  raw: OpenApiOperation;
  requestExample: string;
  responseExample: string;
}

export interface ApiGroup {
  id: string;
  name: string;
  description: string;
  url: string;
  document: OpenApiDocument;
  operations: OperationRecord[];
  tags: Array<{
    id: string;
    name: string;
    description: string;
    operations: OperationRecord[];
  }>;
}

export interface SchemaField {
  name: string;
  path: string;
  type: string;
  required: boolean;
  description: string;
  depth: number;
  children: SchemaField[];
}
