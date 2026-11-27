<script setup lang="ts">
import { computed, inject, nextTick, ref, watch } from "vue";
import { message } from "ant-design-vue";
import {
  ClearOutlined,
  CodeOutlined,
  CopyOutlined,
  DownloadOutlined,
  StopOutlined
} from "@ant-design/icons-vue";
import type { OpenApiDocument, OperationRecord } from "../types/openapi";
import type { DebugStreamEvent } from "../core/stream/StreamBuffer";
import { parseEventJson, rawEventData } from "../core/eventJson";
import { workspaceKey } from "../composables/workspaceContext";
import MarkdownExample from "./MarkdownExample.vue";

const props = defineProps<{
  operation: OperationRecord;
  document: OpenApiDocument;
}>();

const workspace = inject(workspaceKey)!;

type ResponseTab = "content" | "events" | "raw" | "headers";
const activeTab = ref<ResponseTab>("content");
const autoScroll = ref(true);
const eventList = ref<HTMLElement | null>(null);
const rawOutput = ref<HTMLElement | null>(null);
const formattedJsonEvents = ref<Set<number>>(new Set());
const jsonEventCache = new WeakMap<DebugStreamEvent, ReturnType<typeof parseEventJson>>();

const stream = computed(() => workspace.streamSnapshot.value);
const plain = computed(() => workspace.plainResponse.value);
const requestError = computed(() => workspace.error.value);
const hasStream = computed(() => Boolean(stream.value));
const hasActivity = computed(
  () => workspace.hasSent.value || hasStream.value || Boolean(plain.value) || Boolean(requestError.value)
);
const streamActive = computed(
  () =>
    hasStream.value &&
    ["connecting", "open", "streaming"].includes(stream.value?.phase || "")
);

const phaseLabel = computed(() => {
  const labels: Record<string, string> = {
    connecting: "连接中",
    open: "已连接，等待首包",
    streaming: "接收中",
    completed: "已完成",
    cancelled: "已停止",
    error: "异常结束",
    timeout: "请求超时"
  };
  return labels[stream.value?.phase || ""] || "待发送";
});

const statusClass = computed(() => {
  if (requestError.value || stream.value?.phase === "error") {
    return "error";
  }
  if (stream.value?.phase === "timeout") {
    return "timeout";
  }
  if (stream.value?.phase === "cancelled") {
    return "cancelled";
  }
  if (stream.value) {
    return stream.value.phase;
  }
  if (plain.value) {
    return plain.value.status >= 400 ? "error" : "completed";
  }
  return "idle";
});

const httpStatus = computed(() =>
  hasStream.value ? stream.value?.httpStatus : plain.value?.status
);

const elapsed = computed(() =>
  hasStream.value ? stream.value?.elapsed : plain.value?.elapsed
);

const byteSize = computed(() =>
  hasStream.value ? stream.value?.receivedBytes : plain.value?.size
);

const contentType = computed(() =>
  hasStream.value ? stream.value?.contentType : plain.value?.mediaType
);

const rawText = computed(() =>
  hasStream.value ? stream.value?.rawText || "" : plain.value?.text || ""
);

const prettyText = computed(() => {
  const text = rawText.value;
  const mediaType = contentType.value || "";
  if (!text) {
    return "";
  }
  if (mediaType.includes("json")) {
    try {
      return JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      return text;
    }
  }
  return text;
});

const binaryImage = computed(
  () => plain.value?.binary && plain.value.mediaType.startsWith("image/")
);

const headerRows = computed(() =>
  Object.entries(
    hasStream.value ? stream.value?.headers || {} : plain.value?.headers || {}
  ).map(([name, value]) => ({ name, value }))
);

function formatBytes(value: number | undefined): string {
  const bytes = value || 0;
  if (bytes >= 1024 * 1024) {
    return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(2)} KB`;
  }
  return `${bytes} B`;
}

function parsedEventJson(event: DebugStreamEvent): ReturnType<typeof parseEventJson> {
  if (!jsonEventCache.has(event)) {
    jsonEventCache.set(event, parseEventJson(event.data));
  }
  return jsonEventCache.get(event) || null;
}

function canFormatEventJson(event: DebugStreamEvent): boolean {
  return parsedEventJson(event) != null;
}

function isEventJsonFormatted(event: DebugStreamEvent): boolean {
  return canFormatEventJson(event) && formattedJsonEvents.value.has(event.sequence);
}

function formatEventData(event: DebugStreamEvent): string {
  const parsed = parsedEventJson(event);
  if (parsed && isEventJsonFormatted(event)) {
    return parsed.formatted;
  }
  return rawEventData(event.data);
}

function toggleEventJson(event: DebugStreamEvent): void {
  const next = new Set(formattedJsonEvents.value);
  if (next.has(event.sequence)) {
    next.delete(event.sequence);
  } else {
    next.add(event.sequence);
  }
  formattedJsonEvents.value = next;
}

function eventType(event: DebugStreamEvent): string {
  return event.event || "message";
}

async function copyText(value: string): Promise<void> {
  if (!value) {
    return;
  }
  await navigator.clipboard.writeText(value);
  message.success("已复制");
}

function exportText(): void {
  const content = rawText.value;
  if (!content) {
    return;
  }
  const url = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${props.operation.operationId || "response"}-stream.txt`;
  anchor.click();
  URL.revokeObjectURL(url);
}

async function scrollLatest(): Promise<void> {
  if (!autoScroll.value) {
    return;
  }
  await nextTick();
  const target =
    activeTab.value === "events" ? eventList.value : rawOutput.value;
  if (target) {
    target.scrollTop = target.scrollHeight;
  }
}

watch(
  () => stream.value?.updatedAt,
  () => {
    if (hasStream.value && activeTab.value === "content") {
      activeTab.value = "events";
    }
    void scrollLatest();
  }
);

watch(
  () => stream.value?.id,
  () => {
    formattedJsonEvents.value = new Set();
  }
);

watch(plain, value => {
  if (value) {
    activeTab.value = "content";
  }
});

watch(requestError, value => {
  if (value) {
    activeTab.value = "content";
  }
});
</script>

<template>
  <section class="panel response-panel">
    <div class="panel-heading response-heading">
      <div>
        <span class="eyebrow">RESPONSE</span>
        <h3>响应结果</h3>
      </div>
      <div v-if="hasActivity" class="response-actions">
        <a-button
          v-if="streamActive"
          danger
          size="small"
          @click="workspace.stop()"
        >
          <template #icon><StopOutlined /></template>
          停止
        </a-button>
        <a-tooltip title="复制当前内容">
          <a-button size="small" type="text" @click="copyText(rawText)">
            <template #icon><CopyOutlined /></template>
          </a-button>
        </a-tooltip>
        <a-tooltip title="导出已接收内容">
          <a-button size="small" type="text" @click="exportText">
            <template #icon><DownloadOutlined /></template>
          </a-button>
        </a-tooltip>
        <a-tooltip title="清空结果">
          <a-button size="small" type="text" @click="workspace.clear()">
            <template #icon><ClearOutlined /></template>
          </a-button>
        </a-tooltip>
      </div>
    </div>

    <div v-if="hasActivity" class="response-meta">
      <span class="response-status" :class="statusClass">
        <i></i>
        {{ phaseLabel }}
      </span>
      <span v-if="httpStatus"><b>HTTP</b> {{ httpStatus }}</span>
      <span v-if="elapsed != null"><b>耗时</b> {{ elapsed }} ms</span>
      <span v-if="hasStream"><b>首事件</b> {{ stream?.firstEventCost ?? "-" }} ms</span>
      <span v-if="hasStream"><b>事件</b> {{ stream?.eventCount ?? 0 }}</span>
      <span><b>大小</b> {{ formatBytes(byteSize) }}</span>
      <span v-if="contentType" class="content-type-stat">
        {{ contentType }}
      </span>
    </div>

    <div v-if="!hasActivity" class="response-empty-scroll panel-scroll response-example">
      <div class="example-intro">
        <span class="soft-badge">默认响应示例</span>
        <p>发送请求后，右侧会自动切换为实时结果，无需滚动页面查找。</p>
      </div>
      <MarkdownExample :markdown="operation.responseExample" />
    </div>

    <template v-else>
      <div class="response-tabs" role="tablist" aria-label="响应视图">
        <button
          v-if="hasStream"
          type="button"
          :class="{ active: activeTab === 'events' }"
          @click="activeTab = 'events'"
        >
          事件 <span>{{ stream?.eventCount || 0 }}</span>
        </button>
        <button
          type="button"
          :class="{ active: activeTab === 'content' }"
          @click="activeTab = 'content'"
        >
          内容
        </button>
        <button
          type="button"
          :class="{ active: activeTab === 'raw' }"
          @click="activeTab = 'raw'"
        >
          原始
        </button>
        <button
          type="button"
          :class="{ active: activeTab === 'headers' }"
          @click="activeTab = 'headers'"
        >
          响应头
        </button>
        <label v-if="hasStream" class="auto-scroll-toggle">
          <input v-model="autoScroll" type="checkbox" />
          自动滚动
        </label>
      </div>

      <div class="response-content panel-scroll">
        <div v-if="requestError" class="response-error">
          <strong>请求未完成</strong>
          <p>{{ requestError.message }}</p>
        </div>

        <div
          v-else-if="activeTab === 'events'"
          ref="eventList"
          class="event-list"
        >
          <div v-if="!stream?.events.length" class="stream-waiting">
            <span class="pulse-dot"></span>
            <p>已连接，正在等待首个事件…</p>
          </div>
          <div
            v-for="event in stream?.events"
            :key="event.sequence"
            class="event-card"
          >
            <div class="event-card-heading">
              <span class="event-number">#{{ event.sequence }}</span>
              <span class="event-type">{{ eventType(event) }}</span>
              <button
                v-if="canFormatEventJson(event)"
                type="button"
                class="event-json-toggle"
                :class="{ active: isEventJsonFormatted(event) }"
                :title="isEventJsonFormatted(event) ? '切换为原始字符串' : '格式化 JSON'"
                @click="toggleEventJson(event)"
              >
                <CodeOutlined />
                JSON
              </button>
              <span v-if="event.id" class="event-id">ID {{ event.id }}</span>
              <time>{{ new Date(event.receivedAt).toLocaleTimeString() }}</time>
            </div>
            <pre>{{ formatEventData(event) }}</pre>
            <div v-if="event.parseWarning" class="event-warning">
              {{ event.parseWarning }}
            </div>
          </div>
          <div v-if="stream?.truncated" class="event-warning">
            展示内容已达到上限，后续事件仍在接收但不再追加，以避免页面内存持续增长。
          </div>
          <div v-if="stream?.error && stream.phase !== 'completed'" class="event-warning">
            {{ stream.error.message }}
          </div>
        </div>

        <div
          v-else-if="activeTab === 'content'"
          ref="rawOutput"
          class="response-output"
        >
          <div v-if="binaryImage" class="binary-preview">
            <img :src="plain?.objectUrl" alt="接口响应图片" />
          </div>
          <div v-else-if="plain?.binary" class="binary-preview">
            <p>该响应为二进制文件：{{ plain.downloadName }}</p>
            <a-button type="primary" :href="plain.objectUrl" :download="plain.downloadName">
              下载文件
            </a-button>
          </div>
          <pre v-else-if="prettyText" class="code-output">{{ prettyText }}</pre>
          <div v-else-if="!streamActive" class="quiet-empty">响应体为空</div>
          <div v-else class="stream-waiting">
            <span class="pulse-dot"></span>
            <p>正在等待响应数据…</p>
          </div>
        </div>

        <div
          v-else-if="activeTab === 'raw'"
          ref="rawOutput"
          class="response-output"
        >
          <pre class="code-output">{{ rawText || (streamActive ? "等待数据流…" : "无原始响应内容") }}</pre>
        </div>

        <div v-else class="header-list">
          <div v-if="!headerRows.length" class="quiet-empty">响应头为空</div>
          <div v-for="header in headerRows" :key="header.name" class="header-row">
            <code>{{ header.name }}</code>
            <span>{{ header.value }}</span>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>
