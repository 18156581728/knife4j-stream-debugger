import type { OperationRecord } from "../types/openapi";

export interface DebugRequestValues {
  path: Record<string, string>;
  query: Record<string, string>;
  header: Record<string, string>;
  cookie: Record<string, string>;
  body: string;
  bodyMediaType: string;
  globalHeaders: Record<string, string>;
}

export interface FetchRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
  credentials: RequestCredentials;
}

function appendParams(url: string, params: Record<string, string>): string {
  const query = Object.entries(params)
    .filter(([, value]) => value !== "")
    .map(
      ([key, value]) =>
        `${encodeURIComponent(key)}=${encodeURIComponent(value)}`
    );
  if (!query.length) {
    return url;
  }
  return `${url}${url.includes("?") ? "&" : "?"}${query.join("&")}`;
}

export function buildDebugRequest(
  operation: OperationRecord,
  values: DebugRequestValues
): FetchRequest {
  let path = operation.path;
  Object.entries(values.path).forEach(([name, value]) => {
    path = path.replace(`{${name}}`, encodeURIComponent(value));
  });

  const headers: Record<string, string> = {
    ...values.globalHeaders,
    ...Object.fromEntries(
      Object.entries(values.header).filter(([, value]) => value !== "")
    )
  };
  const bodyAllowed = !["GET", "HEAD"].includes(operation.method);
  const hasBody = bodyAllowed && values.body.trim() !== "";
  if (hasBody && values.bodyMediaType) {
    headers["Content-Type"] = values.bodyMediaType;
  }

  const browserManaged = new Set([
    "content-length",
    "host",
    "cookie",
    "connection",
    "sec-fetch-mode",
    "sec-fetch-site"
  ]);
  Object.keys(headers).forEach(name => {
    if (!headers[name] || browserManaged.has(name.toLowerCase())) {
      delete headers[name];
    }
  });

  return {
    url: appendParams(path, values.query),
    method: operation.method,
    headers,
    body: hasBody ? values.body : undefined,
    credentials: "same-origin"
  };
}

export function buildCurl(request: FetchRequest): string {
  const parts = [`curl -N -X ${request.method} '${request.url}'`];
  Object.entries(request.headers).forEach(([name, value]) => {
    const sensitive = /authorization|cookie|api-key|token/i.test(name);
    parts.push(`-H '${name}: ${sensitive ? "<redacted>" : value}'`);
  });
  if (request.body) {
    parts.push(`--data-raw '${request.body.replace(/'/g, "'\\''")}'`);
  }
  return parts.join(" \\\n  ");
}

export function buildFetchSnippet(request: FetchRequest): string {
  const headers = Object.entries(request.headers).map(([name, value]) => {
    const sensitive = /authorization|cookie|api-key|token/i.test(name);
    return `  "${name}": "${sensitive ? "<redacted>" : value}"`;
  });
  return [
    `const response = await fetch("${request.url}", {`,
    `  method: "${request.method}",`,
    "  headers: {",
    headers.join(",\n"),
    "  },",
    request.body ? `  body: ${JSON.stringify(request.body)},` : "",
    "});",
    "",
    "if (!response.ok) throw new Error(`HTTP ${response.status}`);",
    "const data = await response.text();"
  ]
    .filter(Boolean)
    .join("\n");
}
