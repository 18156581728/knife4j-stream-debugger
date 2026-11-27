<script setup lang="ts">
import { computed, ref } from "vue";
import MarkdownIt from "markdown-it";

const props = withDefaults(
  defineProps<{
    markdown: string;
    compact?: boolean;
  }>(),
  {
    compact: false
  }
);

const view = ref<"preview" | "source">("preview");
const md = new MarkdownIt({
  html: false,
  breaks: true,
  linkify: true,
  typographer: false
});

const defaultLinkOpen =
  md.renderer.rules.link_open ||
  ((tokens, index, options, env, self) => self.renderToken(tokens, index, options));

md.renderer.rules.link_open = (tokens, index, options, env, self) => {
  tokens[index].attrSet("target", "_blank");
  tokens[index].attrSet("rel", "noreferrer noopener");
  return defaultLinkOpen(tokens, index, options, env, self);
};

const rendered = computed(() => md.render(props.markdown || ""));
</script>

<template>
  <div class="markdown-example" :class="{ compact }">
    <div class="example-toolbar">
      <span class="example-label">Markdown</span>
      <div class="inline-segment" role="group" aria-label="示例展示方式">
        <button
          type="button"
          :class="{ active: view === 'preview' }"
          @click="view = 'preview'"
        >
          预览
        </button>
        <button
          type="button"
          :class="{ active: view === 'source' }"
          @click="view = 'source'"
        >
          源码
        </button>
      </div>
    </div>
    <div v-if="view === 'preview'" class="markdown-body" v-html="rendered"></div>
    <pre v-else class="markdown-source"><code>{{ markdown }}</code></pre>
  </div>
</template>
