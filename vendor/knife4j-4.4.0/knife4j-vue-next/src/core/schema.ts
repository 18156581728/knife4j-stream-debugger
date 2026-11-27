import type {
  OpenApiDocument,
  OpenApiSchema,
  ParameterRecord,
  SchemaField
} from "../types/openapi";

export function resolveRef<T>(
  value: T | { $ref?: string } | undefined,
  document: OpenApiDocument
): T | undefined {
  if (!value) {
    return undefined;
  }
  const ref = (value as { $ref?: string }).$ref;
  if (!ref?.startsWith("#/")) {
    return value as T;
  }
  let target: unknown = document;
  ref
    .slice(2)
    .split("/")
    .forEach(part => {
      const key = part.replace(/~1/g, "/").replace(/~0/g, "~");
      if (target && typeof target === "object") {
        target = (target as Record<string, unknown>)[key];
      }
    });
  return target as T;
}

export function parameterExample(
  parameter: ParameterRecord,
  document: OpenApiDocument
): unknown {
  if (parameter.example !== undefined && parameter.example !== null) {
    return parameter.example;
  }
  const schema = resolveRef<OpenApiSchema>(parameter.schema, document) || {};
  return schemaExample(schema, document);
}

export function schemaExample(
  rawSchema: OpenApiSchema | undefined,
  document: OpenApiDocument,
  visited = new Set<string>()
): unknown {
  if (!rawSchema) {
    return null;
  }
  const schema = resolveRef<OpenApiSchema>(rawSchema, document) || {};
  const reference = rawSchema.$ref || schema.$ref;
  if (reference) {
    if (visited.has(reference)) {
      return {};
    }
    visited.add(reference);
  }

  if (schema.example !== undefined) {
    return schema.example;
  }
  if (schema.default !== undefined) {
    return schema.default;
  }
  if (schema.enum?.length) {
    return schema.enum[0];
  }
  if (schema.allOf?.length) {
    const merged: Record<string, unknown> = {};
    const required = new Set<string>();
    schema.allOf.forEach(item => {
      const resolved = resolveRef<OpenApiSchema>(item, document) || item;
      resolved.required?.forEach(name => required.add(name));
      const value = schemaExample(item, document, new Set(visited));
      if (value && typeof value === "object" && !Array.isArray(value)) {
        Object.assign(merged, value);
      }
    });
    if (Object.keys(merged).length === 0) {
      return {};
    }
    return merged;
  }
  const composed = schema.oneOf?.[0] || schema.anyOf?.[0];
  if (composed) {
    return schemaExample(composed, document, visited);
  }

  switch (schema.type) {
    case "object": {
      const result: Record<string, unknown> = {};
      Object.entries(schema.properties || {}).forEach(([name, property]) => {
        result[name] = schemaExample(property, document, new Set(visited));
      });
      if (Object.keys(result).length === 0 && schema.additionalProperties) {
        const additional =
          schema.additionalProperties === true ? {} : schema.additionalProperties;
        result.sample =
          schemaExample(additional, document, new Set(visited)) ?? "示例内容";
      }
      return result;
    }
    case "array":
      return [schemaExample(schema.items, document, new Set(visited))];
    case "integer":
    case "number":
      return 0;
    case "boolean":
      return true;
    case "string":
      if (schema.format === "date") {
        return new Date().toISOString().slice(0, 10);
      }
      if (schema.format === "date-time") {
        return new Date().toISOString();
      }
      if (schema.format === "email") {
        return "user@example.com";
      }
      return "示例文本";
    default:
      if (schema.properties) {
        return schemaExample({ ...schema, type: "object" }, document, visited);
      }
      return schema.additionalProperties ? {} : null;
  }
}

export function typeLabel(schema: OpenApiSchema | undefined): string {
  if (!schema) {
    return "unknown";
  }
  if (schema.$ref) {
    return schema.$ref.split("/").pop() || "object";
  }
  if (schema.type === "array") {
    return `${typeLabel(schema.items)}[]`;
  }
  if (schema.type) {
    return schema.format ? `${schema.type}<${schema.format}>` : schema.type;
  }
  if (schema.oneOf?.length) {
    return schema.oneOf.map(typeLabel).join(" | ");
  }
  if (schema.anyOf?.length) {
    return schema.anyOf.map(typeLabel).join(" | ");
  }
  return "object";
}

export function buildSchemaFields(
  schema: OpenApiSchema | null | undefined,
  document: OpenApiDocument,
  depth = 0,
  parentPath = "",
  seenRefs = new Set<string>()
): SchemaField[] {
  if (!schema || depth > 5) {
    return [];
  }
  const resolved = resolveRef<OpenApiSchema>(schema, document) || schema;
  const reference = schema.$ref || resolved.$ref;
  if (reference) {
    if (seenRefs.has(reference)) {
      return [];
    }
    seenRefs.add(reference);
  }
  const required = new Set(resolved.required || []);
  return Object.entries(resolved.properties || {}).map(([name, property]) => {
    const propertyResolved = resolveRef<OpenApiSchema>(property, document) || property;
    const path = parentPath ? `${parentPath}.${name}` : name;
    return {
      name,
      path,
      type: typeLabel(propertyResolved),
      required: required.has(name),
      description: propertyResolved.description || "",
      depth,
      children: buildSchemaFields(
        property,
        document,
        depth + 1,
        path,
        new Set(seenRefs)
      )
    };
  });
}

export function primitiveValue(value: unknown): string {
  if (value == null) {
    return "";
  }
  if (typeof value === "object") {
    return JSON.stringify(value);
  }
  return String(value);
}
