<script setup lang="ts">
import { ref, watch } from "vue";
import { message } from "ant-design-vue";
import { CopyOutlined } from "@ant-design/icons-vue";

const props = defineProps<{
  open: boolean;
  curl: string;
  fetch: string;
}>();

const emit = defineEmits<{
  (event: "update:open", value: boolean): void;
}>();

const active = ref<"curl" | "fetch">("curl");
const text = ref("");

watch(
  () => [props.open, active.value, props.curl, props.fetch] as const,
  () => {
    text.value = active.value === "curl" ? props.curl : props.fetch;
  },
  { immediate: true }
);

async function copy(): Promise<void> {
  await navigator.clipboard.writeText(text.value);
  message.success("代码已复制");
}
</script>

<template>
  <a-modal
    :open="open"
    title="请求代码"
    width="760px"
    :footer="null"
    @cancel="$emit('update:open', false)"
  >
    <div class="code-modal">
      <div class="code-modal-toolbar">
        <div class="inline-segment large">
          <button type="button" :class="{ active: active === 'curl' }" @click="active = 'curl'">
            cURL
          </button>
          <button type="button" :class="{ active: active === 'fetch' }" @click="active = 'fetch'">
            fetch
          </button>
        </div>
        <a-button size="small" @click="copy">
          <template #icon><CopyOutlined /></template>
          复制
        </a-button>
      </div>
      <pre class="code-output code-modal-output">{{ text }}</pre>
      <p class="modal-footnote">
        认证信息已脱敏。浏览器不会允许页面手动设置 Cookie、Host 等受限请求头。
      </p>
    </div>
  </a-modal>
</template>
