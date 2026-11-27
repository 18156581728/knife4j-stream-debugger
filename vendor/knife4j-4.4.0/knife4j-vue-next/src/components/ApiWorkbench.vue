<script setup lang="ts">
import { provide } from "vue";
import { message } from "ant-design-vue";
import {
  BookOutlined,
  CodeOutlined,
  LinkOutlined,
  SafetyCertificateOutlined,
  ThunderboltOutlined
} from "@ant-design/icons-vue";
import type { OpenApiDocument, OperationRecord } from "../types/openapi";
import { createDebugWorkspace } from "../composables/useDebugWorkspace";
import { workspaceKey } from "../composables/workspaceContext";
import RequestPanel from "./RequestPanel.vue";
import ResponsePanel from "./ResponsePanel.vue";

const props = defineProps<{
  operation: OperationRecord;
  document: OpenApiDocument;
  globalHeaders: Record<string, string>;
}>();

const emit = defineEmits<{
  (event: "open-docs"): void;
  (event: "open-code", payload: { curl: string; fetch: string }): void;
  (event: "open-global-headers"): void;
}>();

const workspace = createDebugWorkspace(
  () => props.operation,
  () => props.document,
  () => props.globalHeaders
);
provide(workspaceKey, workspace);

function openCode(): void {
  emit("open-code", {
    curl: workspace.curl.value,
    fetch: workspace.fetchSnippet.value
  });
}

async function copyAddress(): Promise<void> {
  const url = new URL(props.operation.path, window.location.origin).toString();
  await navigator.clipboard.writeText(url);
  message.success("接口地址已复制");
}
</script>

<template>
  <article
    class="api-workbench"
    :class="{ 'without-description': !operation.description }"
  >
    <header class="api-titlebar">
      <div class="api-main-title">
        <span
          class="method-badge"
          :class="`method-${operation.method.toLowerCase()}`"
        >
          {{ operation.method }}
        </span>
        <div class="api-heading-copy">
          <div class="api-summary-line">
            <h1>{{ operation.summary }}</h1>
            <span v-if="operation.streamKind || operation.streamFlag" class="feature-pill stream">
              <ThunderboltOutlined />
              流式
            </span>
            <span v-if="operation.deprecated" class="feature-pill deprecated">已废弃</span>
          </div>
          <button class="api-path" type="button" title="复制接口地址" @click="copyAddress">
            <span>{{ operation.path }}</span>
            <LinkOutlined />
          </button>
        </div>
      </div>

      <div class="api-title-actions">
        <span
          v-if="operation.security.length"
          class="security-indicator"
          title="接口已声明安全要求"
        >
          <SafetyCertificateOutlined />
          需要认证
        </span>
        <a-button size="middle" @click="$emit('open-docs')">
          <template #icon><BookOutlined /></template>
          接口文档
        </a-button>
        <a-button size="middle" @click="openCode">
          <template #icon><CodeOutlined /></template>
          代码
        </a-button>
      </div>
    </header>

    <p v-if="operation.description" class="api-description">
      {{ operation.description }}
    </p>

    <div class="workbench-grid">
      <RequestPanel
        :operation="operation"
        :document="document"
        @open-global-headers="$emit('open-global-headers')"
      />
      <ResponsePanel :operation="operation" :document="document" />
    </div>
  </article>
</template>
