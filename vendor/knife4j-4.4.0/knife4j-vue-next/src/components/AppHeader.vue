<script setup lang="ts">
import {
  KeyOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  ReadOutlined
} from "@ant-design/icons-vue";

defineProps<{
  title: string;
  version: string;
  groupValue: string;
  groups: Array<{ id: string; name: string }>;
  sidebarOpen: boolean;
}>();

defineEmits<{
  (event: "update:groupValue", value: string): void;
  (event: "toggle-sidebar"): void;
  (event: "open-global-headers"): void;
  (event: "open-overview"): void;
}>();
</script>

<template>
  <header class="app-header">
    <div class="brand-area">
      <button
        class="icon-button header-menu-button"
        type="button"
        :aria-label="sidebarOpen ? '收起目录' : '展开目录'"
        @click="$emit('toggle-sidebar')"
      >
        <MenuFoldOutlined v-if="sidebarOpen" />
        <MenuUnfoldOutlined v-else />
      </button>
      <div class="brand-mark" aria-hidden="true">
        <span>K</span>
      </div>
      <div class="brand-copy">
        <div class="brand-title-row">
          <strong>{{ title }}</strong>
          <span class="version-pill">{{ version }}</span>
        </div>
        <span class="brand-subtitle">API 文档与调试工作台</span>
      </div>
    </div>

    <div class="header-actions">
      <a-select
        class="service-select"
        :value="groupValue"
        :options="groups.map(group => ({ label: group.name, value: group.id }))"
        @change="(value: string) => $emit('update:groupValue', value)"
      />
      <a-tooltip title="项目概览">
        <button class="header-text-button" type="button" @click="$emit('open-overview')">
          <ReadOutlined />
          <span>概览</span>
        </button>
      </a-tooltip>
      <a-tooltip title="全局请求头">
        <button
          class="header-text-button"
          type="button"
          @click="$emit('open-global-headers')"
        >
          <KeyOutlined />
          <span>认证与 Header</span>
        </button>
      </a-tooltip>
    </div>
  </header>
</template>
