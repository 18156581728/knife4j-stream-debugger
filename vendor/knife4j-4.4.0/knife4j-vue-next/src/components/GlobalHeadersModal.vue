<script setup lang="ts">
import { reactive, watch } from "vue";
import { DeleteOutlined, PlusOutlined } from "@ant-design/icons-vue";

interface HeaderRow {
  id: number;
  name: string;
  value: string;
}

const props = defineProps<{
  open: boolean;
  headers: Record<string, string>;
}>();

const emit = defineEmits<{
  (event: "update:open", value: boolean): void;
  (event: "save", value: Record<string, string>): void;
}>();

let sequence = 1;
const rows = reactive<HeaderRow[]>([]);

function loadRows(): void {
  rows.splice(
    0,
    rows.length,
    ...Object.entries(props.headers).map(([name, value]) => ({
      id: sequence++,
      name,
      value
    }))
  );
}

watch(
  () => props.open,
  open => {
    if (open) {
      loadRows();
    }
  }
);

function addRow(name = "", value = ""): void {
  rows.push({ id: sequence++, name, value });
}

function save(): void {
  const headers: Record<string, string> = {};
  rows.forEach(row => {
    const name = row.name.trim();
    if (name) {
      headers[name] = row.value;
    }
  });
  emit("save", headers);
  emit("update:open", false);
}

function addBearer(): void {
  if (!rows.some(row => row.name.toLowerCase() === "authorization")) {
    addRow("Authorization", "Bearer ");
  }
}
</script>

<template>
  <a-modal
    :open="open"
    title="认证与全局 Header"
    width="680px"
    ok-text="保存并应用"
    cancel-text="取消"
    @ok="save"
    @cancel="$emit('update:open', false)"
  >
    <div class="header-modal">
      <p class="modal-description">
        这里的 Header 会附加到当前工作台的每个请求。敏感值不会写入 Raw、响应或导出的 cURL。
      </p>
      <div class="header-editor-head">
        <span>Header 名称</span>
        <span>值</span>
        <span></span>
      </div>
      <div v-for="row in rows" :key="row.id" class="header-editor-row">
        <a-input v-model:value="row.name" placeholder="Authorization" />
        <a-input
          v-model:value="row.value"
          :placeholder="row.name.toLowerCase().includes('authorization') ? 'Bearer <token>' : 'Header 值'"
        />
        <a-button
          type="text"
          danger
          @click="rows.splice(rows.indexOf(row), 1)"
        >
          <template #icon><DeleteOutlined /></template>
        </a-button>
      </div>
      <div class="header-modal-actions">
        <a-button type="dashed" @click="addRow()">
          <template #icon><PlusOutlined /></template>
          添加 Header
        </a-button>
        <a-button @click="addBearer">添加 Bearer Token</a-button>
      </div>
      <div class="security-note">
        <strong>安全提示</strong>
        <p>全局 Header 仅保存在当前浏览器本地。共享电脑使用后请清空认证信息。</p>
      </div>
    </div>
  </a-modal>
</template>
