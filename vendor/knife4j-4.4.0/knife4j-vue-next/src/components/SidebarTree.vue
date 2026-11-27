<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  DownOutlined,
  FileTextOutlined,
  SearchOutlined
} from "@ant-design/icons-vue";
import type { ApiGroup, OperationRecord } from "../types/openapi";

const props = defineProps<{
  group: ApiGroup | null;
  selectedOperationId: string;
  open: boolean;
}>();

const emit = defineEmits<{
  (event: "select", operation: OperationRecord): void;
}>();

const query = ref("");
const expanded = ref<Set<string>>(new Set());

const selectedOperation = computed(() =>
  props.group?.operations.find(operation => operation.id === props.selectedOperationId)
);

const visibleTags = computed(() => {
  const tags = props.group?.tags || [];
  const needle = query.value.trim().toLowerCase();
  if (!needle) {
    return tags;
  }
  return tags
    .map(tag => {
      const tagMatches = tag.name.toLowerCase().includes(needle);
      const operations = tag.operations.filter(operation => {
        const haystack = [
          operation.summary,
          operation.path,
          operation.method,
          tag.name,
          operation.description
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(needle);
      });
      return {
        ...tag,
        operations: tagMatches ? tag.operations : operations
      };
    })
    .filter(tag => tag.operations.length > 0);
});

const resultCount = computed(() =>
  visibleTags.value.reduce((total, tag) => total + tag.operations.length, 0)
);

function isExpanded(tagId: string): boolean {
  return query.value.trim() !== "" || expanded.value.has(tagId);
}

function toggleTag(tagId: string): void {
  if (query.value.trim()) {
    return;
  }
  const next = new Set(expanded.value);
  if (next.has(tagId)) {
    next.delete(tagId);
  } else {
    next.add(tagId);
  }
  expanded.value = next;
}

function select(operation: OperationRecord): void {
  emit("select", operation);
}

watch(
  () => props.group?.id,
  () => {
    query.value = "";
    const initial = selectedOperation.value?.tag || props.group?.tags[0]?.name;
    expanded.value = initial ? new Set([`${props.group?.id}:${initial}`]) : new Set();
  },
  { immediate: true }
);

watch(
  () => props.selectedOperationId,
  () => {
    const tagId = selectedOperation.value?.tag;
    if (tagId && !expanded.value.has(`${props.group?.id}:${tagId}`)) {
      expanded.value = new Set([...expanded.value, `${props.group?.id}:${tagId}`]);
    }
  }
);
</script>

<template>
  <aside class="api-sidebar" :class="{ 'is-open': open }">
    <div class="sidebar-heading">
      <div>
        <span class="eyebrow">接口目录</span>
        <h2>{{ group?.name || "正在加载" }}</h2>
      </div>
      <span class="api-count">{{ resultCount }}</span>
    </div>

    <label class="sidebar-search">
      <SearchOutlined />
      <input v-model="query" type="search" placeholder="搜索路径、方法或名称" />
      <kbd v-if="!query">/</kbd>
    </label>

    <div class="tree-scroll">
      <div v-if="!visibleTags.length" class="tree-empty">
        <FileTextOutlined />
        <span>没有匹配的接口</span>
      </div>
      <section
        v-for="tag in visibleTags"
        :key="tag.id"
        class="tree-group"
      >
        <button
          class="tree-group-heading"
          type="button"
          :aria-expanded="isExpanded(tag.id)"
          @click="toggleTag(tag.id)"
        >
          <span class="tree-chevron" :class="{ expanded: isExpanded(tag.id) }">
            <DownOutlined />
          </span>
          <span class="tree-group-title">{{ tag.name }}</span>
          <span class="tree-group-count">{{ tag.operations.length }}</span>
        </button>
        <div class="tree-children-shell" :class="{ open: isExpanded(tag.id) }">
          <div class="tree-children">
            <button
              v-for="operation in tag.operations"
              :key="operation.id"
              class="tree-operation"
              :class="{ selected: operation.id === selectedOperationId }"
              type="button"
              :title="`${operation.method} ${operation.path}`"
              @click="select(operation)"
            >
              <span
                class="tree-method"
                :class="`method-${operation.method.toLowerCase()}`"
              >
                {{ operation.method }}
              </span>
              <span class="tree-operation-copy">
                <span class="tree-operation-name">{{ operation.summary }}</span>
                <span class="tree-operation-path">{{ operation.path }}</span>
              </span>
            </button>
          </div>
        </div>
      </section>
    </div>
  </aside>
</template>
