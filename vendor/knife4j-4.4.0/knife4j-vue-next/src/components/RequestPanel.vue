<script setup lang="ts">
import { computed, inject, ref } from "vue";
import { message } from "ant-design-vue";
import {
  DeleteOutlined,
  FormatPainterOutlined,
  KeyOutlined,
  PlusOutlined,
  ReloadOutlined,
  SendOutlined,
  StopOutlined
} from "@ant-design/icons-vue";
import type { OpenApiDocument, OperationRecord, ParameterRecord } from "../types/openapi";
import { workspaceKey } from "../composables/workspaceContext";
import MarkdownExample from "./MarkdownExample.vue";

const props = defineProps<{
  operation: OperationRecord;
  document: OpenApiDocument;
}>();

const emit = defineEmits<{
  (event: "open-global-headers"): void;
}>();

const workspace = inject(workspaceKey)!;

const activeView = ref<"parameters" | "example">("parameters");

const parameterGroups = computed(() => {
  const order = ["path", "query", "cookie"] as const;
  const labels = {
    path: "路径参数",
    query: "查询参数",
    cookie: "Cookie 参数"
  };
  return order
    .map(location => ({
      location,
      label: labels[location],
      parameters: props.operation.parameters.filter(item => item.in === location)
    }))
    .filter(group => group.parameters.length > 0);
});

const declaredHeaders = computed(() =>
  props.operation.parameters.filter(parameter => parameter.in === "header")
);

const headerCount = computed(
  () => declaredHeaders.value.length + workspace.customHeaders.value.length
);

const missingRequired = computed(() =>
  props.operation.parameters.filter(parameter => {
    if (!parameter.required) {
      return false;
    }
    const source =
      parameter.in === "path"
        ? workspace.pathValues
        : parameter.in === "query"
          ? workspace.queryValues
          : parameter.in === "header"
            ? workspace.headerValues
            : workspace.cookieValues;
    return !source[parameter.name]?.trim();
  })
);

const parameterStore = (parameter: ParameterRecord): Record<string, string> => {
  if (parameter.in === "path") {
    return workspace.pathValues;
  }
  if (parameter.in === "query") {
    return workspace.queryValues;
  }
  if (parameter.in === "header") {
    return workspace.headerValues;
  }
  return workspace.cookieValues;
};

const supportsJsonFormat = computed(
  () =>
    workspace.bodyMediaType.value.includes("json") &&
    workspace.body.value.trim() !== ""
);

const sendLabel = computed(() =>
  workspace.sending.value ? "停止请求" : "发送请求"
);

function formatBody(): void {
  try {
    workspace.body.value = JSON.stringify(
      JSON.parse(workspace.body.value),
      null,
      2
    );
    message.success("JSON 已格式化");
  } catch {
    message.warning("请求体不是有效 JSON，未执行格式化");
  }
}

async function submit(): Promise<void> {
  if (workspace.sending.value) {
    workspace.stop();
    return;
  }
  if (missingRequired.value.length) {
    message.warning(`请填写必填参数：${missingRequired.value.map(item => item.name).join("、")}`);
    return;
  }
  await workspace.send();
}

function resetRequest(): void {
  workspace.resetRequest();
  message.success("已清空保存的参数并加载接口示例");
}
</script>

<template>
  <section class="panel request-panel">
    <div class="panel-heading">
      <div>
        <span class="eyebrow">REQUEST</span>
        <h3>请求配置</h3>
      </div>
      <div class="request-heading-actions">
        <a-tooltip title="清空当前接口保存的参数并加载 OpenAPI 示例">
          <a-button size="small" type="text" @click="resetRequest">
            <template #icon><ReloadOutlined /></template>
            加载示例
          </a-button>
        </a-tooltip>
        <div class="inline-segment large" role="group" aria-label="请求面板视图">
          <button
            type="button"
            :class="{ active: activeView === 'parameters' }"
            @click="activeView = 'parameters'"
          >
            参数
          </button>
          <button
            type="button"
            :class="{ active: activeView === 'example' }"
            @click="activeView = 'example'"
          >
            示例
          </button>
        </div>
      </div>
    </div>

    <div v-if="activeView === 'example'" class="panel-scroll">
      <MarkdownExample :markdown="operation.requestExample" />
    </div>

    <div v-else class="request-scroll panel-scroll">
      <div v-if="!parameterGroups.length && !operation.requestBody" class="no-params">
        此接口不需要输入参数，可以直接发送请求。
      </div>

      <section
        v-for="group in parameterGroups"
        :key="group.location"
        class="parameter-section"
      >
        <div class="section-heading">
          <h4>{{ group.label }}</h4>
          <span>{{ group.parameters.length }}</span>
        </div>
        <div
          v-for="parameter in group.parameters"
          :key="parameter.id"
          class="field-row"
        >
          <label class="field-label" :for="parameter.id">
            <span>{{ parameter.name }}</span>
            <i v-if="parameter.required">*</i>
            <small>{{ parameter.typeLabel }}</small>
          </label>
          <a-input
            :id="parameter.id"
            v-model:value="parameterStore(parameter)[parameter.name]"
            :placeholder="parameter.description || `请输入 ${parameter.name}`"
            allow-clear
          />
          <p v-if="parameter.description" class="field-help">
            {{ parameter.description }}
          </p>
        </div>
        <a-alert
          v-if="group.location === 'cookie'"
          type="info"
          show-icon
          message="浏览器会管理 Cookie，不能通过页面脚本手动写入 Cookie Header。跨域调试请由服务端配置 CORS。"
        />
      </section>

      <section class="parameter-section header-section">
        <div class="section-heading">
          <h4>请求 Header</h4>
          <span>{{ headerCount }}</span>
        </div>
        <div class="header-section-actions">
          <a-button size="small" @click="workspace.addCustomHeader()">
            <template #icon><PlusOutlined /></template>
            添加请求 Header
          </a-button>
          <a-button size="small" type="text" @click="emit('open-global-headers')">
            <template #icon><KeyOutlined /></template>
            全局认证与 Header
          </a-button>
        </div>

        <div
          v-for="parameter in declaredHeaders"
          :key="parameter.id"
          class="field-row"
        >
          <label class="field-label" :for="parameter.id">
            <span>{{ parameter.name }}</span>
            <i v-if="parameter.required">*</i>
            <small>{{ parameter.typeLabel }}</small>
          </label>
          <a-input
            :id="parameter.id"
            v-model:value="workspace.headerValues[parameter.name]"
            :placeholder="parameter.description || `请输入 ${parameter.name}`"
            allow-clear
          />
          <p v-if="parameter.description" class="field-help">
            {{ parameter.description }}
          </p>
        </div>

        <div
          v-for="row in workspace.customHeaders.value"
          :key="row.id"
          class="custom-header-row"
        >
          <a-input
            v-model:value="row.name"
            class="custom-header-name"
            placeholder="Header 名称"
          />
          <a-input
            v-model:value="row.value"
            class="custom-header-value"
            placeholder="Header 值"
          />
          <a-tooltip title="删除此 Header">
            <a-button
              type="text"
              danger
              aria-label="删除此 Header"
              @click="workspace.removeCustomHeader(row.id)"
            >
              <template #icon><DeleteOutlined /></template>
            </a-button>
          </a-tooltip>
        </div>

        <p
          v-if="!declaredHeaders.length && !workspace.customHeaders.value.length"
          class="header-empty-help"
        >
          该接口未声明固定 Header。需要认证或业务标识时，可直接添加，或使用右上角的全局配置。
        </p>
      </section>

      <section v-if="operation.requestBody" class="parameter-section body-section">
        <div class="section-heading">
          <h4>请求体</h4>
          <span v-if="operation.requestBody.required" class="required-label">必填</span>
        </div>
        <div class="body-toolbar">
          <a-select
            v-if="operation.requestMediaTypes.length"
            v-model:value="workspace.bodyMediaType.value"
            class="content-type-select"
            size="small"
            :options="operation.requestMediaTypes.map(type => ({ label: type, value: type }))"
          />
          <span class="body-hint">Ctrl / Cmd + Enter 发送</span>
          <a-tooltip title="格式化 JSON">
            <a-button
              size="small"
              type="text"
              :disabled="!supportsJsonFormat"
              @click="formatBody"
            >
              <template #icon><FormatPainterOutlined /></template>
            </a-button>
          </a-tooltip>
        </div>
        <textarea
          v-model="workspace.body.value"
          class="code-textarea request-body"
          spellcheck="false"
          placeholder="输入请求体"
          @keydown.ctrl.enter.prevent="submit"
          @keydown.meta.enter.prevent="submit"
        ></textarea>
      </section>
    </div>

    <footer class="request-footer">
      <div class="stream-options">
        <label>
          <span>流式模式</span>
          <a-select
            v-model:value="workspace.streamMode.value"
            size="small"
            :options="[
              { label: '自动识别', value: 'auto' },
              { label: '强制开启', value: 'on' },
              { label: '关闭', value: 'off' }
            ]"
          />
        </label>
        <label v-if="workspace.streamMode.value !== 'off'">
          <span>空闲超时</span>
          <a-select
            v-model:value="workspace.idleTimeout.value"
            size="small"
            :options="[
              { label: '30 秒', value: 30000 },
              { label: '60 秒', value: 60000 },
              { label: '120 秒', value: 120000 },
              { label: '不限制', value: 0 }
            ]"
          />
        </label>
      </div>
      <a-button
        class="send-request-button"
        :class="{ 'is-sending': workspace.sending.value }"
        :type="workspace.sending.value ? 'default' : 'primary'"
        :danger="workspace.sending.value"
        size="large"
        @click="submit"
      >
        <template #icon>
          <StopOutlined v-if="workspace.sending.value" />
          <SendOutlined v-else />
        </template>
        {{ sendLabel }}
      </a-button>
    </footer>
  </section>
</template>
