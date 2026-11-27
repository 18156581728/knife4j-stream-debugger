<script setup lang="ts">
import { computed } from "vue";
import type { ApiCatalog } from "../api/load";

const props = defineProps<{
  open: boolean;
  catalog: ApiCatalog | null;
}>();

defineEmits<{
  (event: "update:open", value: boolean): void;
}>();

const operationCount = computed(
  () => props.catalog?.groups.reduce((total, group) => total + group.operations.length, 0) || 0
);
const streamCount = computed(
  () =>
    props.catalog?.groups.reduce(
      (total, group) =>
        total + group.operations.filter(operation => operation.streamKind || operation.streamFlag).length,
      0
    ) || 0
);
const tagCount = computed(
  () => props.catalog?.groups.reduce((total, group) => total + group.tags.length, 0) || 0
);
</script>

<template>
  <a-modal
    :open="open"
    title="项目概览"
    :footer="null"
    width="760px"
    @cancel="$emit('update:open', false)"
  >
    <div class="overview-modal">
      <div class="overview-intro">
        <span class="eyebrow">API STUDIO</span>
        <h2>{{ catalog?.title || "API 工作台" }}</h2>
        <p>选择左侧接口后即可在同一个工作台查看参数、发送请求并观察流式响应。</p>
      </div>
      <div class="overview-stats">
        <div><strong>{{ operationCount }}</strong><span>接口</span></div>
        <div><strong>{{ tagCount }}</strong><span>分组</span></div>
        <div><strong>{{ streamCount }}</strong><span>流式接口</span></div>
        <div><strong>{{ catalog?.version || "-" }}</strong><span>API 版本</span></div>
      </div>
      <div class="overview-groups">
        <h3>接口分组</h3>
        <div
          v-for="group in catalog?.groups"
          :key="group.id"
          class="overview-group-row"
        >
          <span>{{ group.name }}</span>
          <small>{{ group.operations.length }} 个接口</small>
        </div>
      </div>
      <div class="overview-tips">
        <div>
          <strong>快捷调试</strong>
          <p>点击目录中的接口即可调试，无需切换“文档 / 调试”卡片。</p>
        </div>
        <div>
          <strong>流式观察</strong>
          <p>SSE、NDJSON 和 Flux 响应会按事件增量显示，可随时停止。</p>
        </div>
      </div>
    </div>
  </a-modal>
</template>
