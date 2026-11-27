<script setup lang="ts">
import { computed } from "vue";
import type {
  OpenApiDocument,
  OpenApiSchema,
  OperationRecord,
  SchemaField
} from "../types/openapi";
import { buildSchemaFields, typeLabel } from "../core/schema";
import MarkdownExample from "./MarkdownExample.vue";

const props = defineProps<{
  open: boolean;
  operation: OperationRecord | null;
  document: OpenApiDocument | null;
}>();

defineEmits<{
  (event: "close"): void;
}>();

const requestFields = computed(() =>
  props.operation && props.document
    ? buildSchemaFields(props.operation.requestSchema, props.document)
    : []
);

const responseSections = computed(() =>
  (props.operation?.responses || []).map(response => ({
    ...response,
    fields:
      props.document && response.schema
        ? buildSchemaFields(response.schema, props.document)
        : []
  }))
);

const models = computed(() =>
  Object.entries(props.document?.components?.schemas || {}).slice(0, 30)
);

function renderFieldRows(fields: SchemaField[]): SchemaField[] {
  return fields.flatMap(field => [field, ...renderFieldRows(field.children)]);
}

function schemaName(schema: OpenApiSchema): string {
  return typeLabel(schema);
}
</script>

<template>
  <a-drawer
    :open="open"
    :width="760"
    placement="right"
    :body-style="{ padding: '0' }"
    @close="$emit('close')"
  >
    <template #title>
      <div class="drawer-title">
        <span>接口文档</span>
        <small v-if="operation">{{ operation.method }} {{ operation.path }}</small>
      </div>
    </template>
    <div v-if="operation" class="docs-drawer">
      <section class="docs-section">
        <h3>{{ operation.summary }}</h3>
        <MarkdownExample
          v-if="operation.description"
          :markdown="operation.description"
          compact
        />
        <p v-else class="quiet-empty">该接口没有附加说明。</p>
        <div class="docs-meta-grid">
          <div><span>Operation ID</span><code>{{ operation.operationId }}</code></div>
          <div><span>请求类型</span><code>{{ operation.requestMediaTypes.join(", ") || "无" }}</code></div>
          <div><span>响应类型</span><code>{{ operation.produces.join(", ") || "无" }}</code></div>
          <div><span>作者</span><code>{{ operation.author || "未标注" }}</code></div>
        </div>
      </section>

      <section class="docs-section">
        <div class="docs-section-heading">
          <h3>请求参数</h3>
          <span>{{ operation.parameters.length }}</span>
        </div>
        <div v-if="operation.parameters.length" class="docs-table-wrap">
          <table class="docs-table">
            <thead>
              <tr>
                <th>参数</th>
                <th>位置</th>
                <th>类型</th>
                <th>必填</th>
                <th>说明</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="parameter in operation.parameters" :key="parameter.id">
                <td><code>{{ parameter.name }}</code></td>
                <td>{{ parameter.in }}</td>
                <td>{{ parameter.typeLabel }}</td>
                <td>{{ parameter.required ? "是" : "否" }}</td>
                <td>{{ parameter.description || "-" }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else class="quiet-empty">无请求参数</p>

        <template v-if="requestFields.length">
          <h4>请求体字段</h4>
          <div class="docs-table-wrap">
            <table class="docs-table">
              <thead>
                <tr>
                  <th>字段</th>
                  <th>类型</th>
                  <th>必填</th>
                  <th>说明</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="field in renderFieldRows(requestFields)" :key="field.path">
                  <td>
                    <code :style="{ paddingLeft: `${field.depth * 16}px` }">
                      {{ field.name }}
                    </code>
                  </td>
                  <td>{{ field.type }}</td>
                  <td>{{ field.required ? "是" : "否" }}</td>
                  <td>{{ field.description || "-" }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </section>

      <section class="docs-section">
        <div class="docs-section-heading">
          <h3>响应定义</h3>
          <span>{{ responseSections.length }}</span>
        </div>
        <details
          v-for="response in responseSections"
          :key="response.status"
          class="response-definition"
          open
        >
          <summary>
            <span class="http-code">{{ response.status }}</span>
            <span>{{ response.description }}</span>
            <small>{{ response.mediaTypes.join(", ") }}</small>
          </summary>
          <table v-if="response.fields.length" class="docs-table">
            <thead>
              <tr>
                <th>字段</th>
                <th>类型</th>
                <th>必填</th>
                <th>说明</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="field in renderFieldRows(response.fields)" :key="field.path">
                <td>
                  <code :style="{ paddingLeft: `${field.depth * 16}px` }">
                    {{ field.name }}
                  </code>
                </td>
                <td>{{ field.type }}</td>
                <td>{{ field.required ? "是" : "否" }}</td>
                <td>{{ field.description || "-" }}</td>
              </tr>
            </tbody>
          </table>
          <p v-else class="quiet-empty">此响应没有结构化字段。</p>
        </details>
      </section>

      <section v-if="models.length" class="docs-section">
        <div class="docs-section-heading">
          <h3>数据模型</h3>
          <span>{{ models.length }}</span>
        </div>
        <details
          v-for="[name, schema] in models"
          :key="name"
          class="model-definition"
        >
          <summary>
            <code>{{ name }}</code>
            <span>{{ schemaName(schema as OpenApiSchema) }}</span>
          </summary>
          <table
            v-if="document && buildSchemaFields(schema as OpenApiSchema, document).length"
            class="docs-table"
          >
            <thead>
              <tr>
                <th>字段</th>
                <th>类型</th>
                <th>必填</th>
                <th>说明</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="field in renderFieldRows(
                  buildSchemaFields(schema as OpenApiSchema, document)
                )"
                :key="field.path"
              >
                <td>
                  <code :style="{ paddingLeft: `${field.depth * 16}px` }">
                    {{ field.name }}
                  </code>
                </td>
                <td>{{ field.type }}</td>
                <td>{{ field.required ? "是" : "否" }}</td>
                <td>{{ field.description || "-" }}</td>
              </tr>
            </tbody>
          </table>
          <p v-else class="quiet-empty">此模型没有可展开字段。</p>
        </details>
      </section>
    </div>
  </a-drawer>
</template>
