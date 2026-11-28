<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import type { ThemeConfig } from "ant-design-vue/es/config-provider/context";
import AppHeader from "./components/AppHeader.vue";
import ApiWorkbench from "./components/ApiWorkbench.vue";
import SidebarTree from "./components/SidebarTree.vue";
import DocsDrawer from "./components/DocsDrawer.vue";
import CodeModal from "./components/CodeModal.vue";
import GlobalHeadersModal from "./components/GlobalHeadersModal.vue";
import OverviewModal from "./components/OverviewModal.vue";
import { loadApiCatalog, type ApiCatalog } from "./api/load";
import type { OperationRecord } from "./types/openapi";

const HEADER_STORAGE_KEY = "knife4j.globalHeaders.v2";
const FONT_SCALE_STORAGE_KEY = "knife4j.fontScale.v1";

type FontScale = "standard" | "comfortable" | "large";

const FONT_SCALE_FACTORS: Record<FontScale, number> = {
  standard: 1,
  comfortable: 1.1,
  large: 1.2
};

const loading = ref(true);
const loadError = ref("");
const catalog = ref<ApiCatalog | null>(null);
const selectedGroupId = ref("");
const selectedOperationId = ref("");
const sidebarOpen = ref(true);
const docsOpen = ref(false);
const codeOpen = ref(false);
const headersOpen = ref(false);
const overviewOpen = ref(false);
const codePayload = ref({ curl: "", fetch: "" });
const globalHeaders = ref<Record<string, string>>(readStoredHeaders());
const fontScale = ref<FontScale>(readStoredFontScale());
const fontScaleFactor = computed(() => FONT_SCALE_FACTORS[fontScale.value]);

const theme = computed<ThemeConfig>(() => {
  const scale = fontScaleFactor.value;
  return {
    token: {
      colorPrimary: "#386f62",
      colorInfo: "#386f62",
      colorSuccess: "#3f7b5f",
      colorWarning: "#b7813a",
      colorError: "#b4544c",
      borderRadius: 9,
      fontSize: 14 * scale,
      fontSizeSM: 12 * scale,
      fontSizeLG: 16 * scale,
      colorText: "#24332e",
      colorTextSecondary: "#68766f",
      colorBorder: "#dfe3dc",
      colorBgContainer: "#ffffff",
      colorBgLayout: "#f3f5f1",
      fontFamily:
        '"Segoe UI", "PingFang SC", "Microsoft YaHei", ui-sans-serif, system-ui, sans-serif'
    }
  };
});

function readStoredFontScale(): FontScale {
  try {
    const value = localStorage.getItem(FONT_SCALE_STORAGE_KEY);
    return value === "standard" || value === "large" ? value : "comfortable";
  } catch {
    return "comfortable";
  }
}

watch(
  fontScale,
  value => {
    document.documentElement.style.setProperty(
      "--font-scale",
      String(FONT_SCALE_FACTORS[value])
    );
    try {
      localStorage.setItem(FONT_SCALE_STORAGE_KEY, value);
    } catch {
      // Font sizing still works when browser storage is unavailable.
    }
  },
  { immediate: true }
);

const selectedGroup = computed(
  () => catalog.value?.groups.find(group => group.id === selectedGroupId.value) || null
);

const selectedOperation = computed(
  () =>
    selectedGroup.value?.operations.find(
      operation => operation.id === selectedOperationId.value
    ) || null
);

const groupOptions = computed(
  () =>
    catalog.value?.groups.map(group => ({
      id: group.id,
      name: group.name
    })) || []
);

function readStoredHeaders(): Record<string, string> {
  try {
    const raw = localStorage.getItem(HEADER_STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string"
      )
    );
  } catch {
    return {};
  }
}

function chooseOperation(operation: OperationRecord | undefined): void {
  if (!operation) {
    return;
  }
  selectedGroupId.value = operation.groupId;
  selectedOperationId.value = operation.id;
  const encoded = encodeURIComponent(operation.id);
  history.replaceState(null, "", `#op=${encoded}`);
  if (window.matchMedia("(max-width: 960px)").matches) {
    sidebarOpen.value = false;
  }
}

function chooseGroup(groupId: string): void {
  const group = catalog.value?.groups.find(item => item.id === groupId);
  if (!group?.operations.length) {
    selectedGroupId.value = groupId;
    selectedOperationId.value = "";
    return;
  }
  const first = group.operations[0];
  chooseOperation(first);
}

async function load(): Promise<void> {
  loading.value = true;
  loadError.value = "";
  try {
    const result = await loadApiCatalog();
    catalog.value = result;
    document.title = `${result.title} · Knife4j API Studio`;
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const requestedId = hash.get("op");
    const requested = result.groups
      .flatMap(group => group.operations)
      .find(operation => operation.id === requestedId);
    chooseOperation(requested || result.groups[0]?.operations[0]);
    sidebarOpen.value = !window.matchMedia("(max-width: 960px)").matches;
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : "无法加载 API 文档";
  } finally {
    loading.value = false;
  }
}

function saveHeaders(headers: Record<string, string>): void {
  globalHeaders.value = headers;
  localStorage.setItem(HEADER_STORAGE_KEY, JSON.stringify(headers));
}

function openCode(payload: { curl: string; fetch: string }): void {
  codePayload.value = payload;
  codeOpen.value = true;
}

onMounted(load);
</script>

<template>
  <a-config-provider :theme="theme">
    <div class="app-shell">
      <AppHeader
        :title="catalog?.title || 'Knife4j API Studio'"
        :version="catalog?.version || 'loading'"
        :group-value="selectedGroupId"
        :groups="groupOptions"
        :font-scale="fontScale"
        :sidebar-open="sidebarOpen"
        @update:group-value="chooseGroup"
        @update:font-scale="fontScale = $event"
        @toggle-sidebar="sidebarOpen = !sidebarOpen"
        @open-global-headers="headersOpen = true"
        @open-overview="overviewOpen = true"
      />

      <div class="app-body">
        <SidebarTree
          :group="selectedGroup"
          :selected-operation-id="selectedOperationId"
          :open="sidebarOpen"
          @select="chooseOperation"
        />
        <button
          v-if="sidebarOpen"
          class="sidebar-scrim"
          type="button"
          aria-label="关闭目录"
          @click="sidebarOpen = false"
        ></button>

        <main class="main-stage">
          <div v-if="loading" class="stage-state loading-state">
            <span class="loading-orbit"></span>
            <h1>正在读取 OpenAPI 定义</h1>
            <p>加载完成后会自动进入首个接口的调试工作台。</p>
          </div>

          <div v-else-if="loadError" class="stage-state error-state">
            <span class="state-icon">!</span>
            <h1>文档加载失败</h1>
            <p>{{ loadError }}</p>
            <a-button type="primary" @click="load">重新加载</a-button>
          </div>

          <div v-else-if="!selectedOperation" class="stage-state empty-state">
            <span class="state-icon">∅</span>
            <h1>当前分组没有接口</h1>
            <p>请检查 OpenAPI 扫描配置或切换其他接口分组。</p>
          </div>

          <ApiWorkbench
            v-else-if="selectedGroup"
            :key="selectedOperation.id"
            :operation="selectedOperation"
            :document="selectedGroup.document"
            :global-headers="globalHeaders"
            @open-docs="docsOpen = true"
            @open-code="openCode"
            @open-global-headers="headersOpen = true"
          />
        </main>
      </div>

      <DocsDrawer
        :open="docsOpen"
        :operation="selectedOperation"
        :document="selectedGroup?.document || null"
        @close="docsOpen = false"
      />
      <CodeModal
        v-model:open="codeOpen"
        :curl="codePayload.curl"
        :fetch="codePayload.fetch"
      />
      <GlobalHeadersModal
        v-model:open="headersOpen"
        :headers="globalHeaders"
        @save="saveHeaders"
      />
      <OverviewModal v-model:open="overviewOpen" :catalog="catalog" />
    </div>
  </a-config-provider>
</template>
