<script setup lang="ts">
import { ref, watch, onMounted, onBeforeUnmount, onActivated, onDeactivated } from 'vue';
import { InkEngine } from '../main';
import type { InkSceneProps, InkSceneHandle } from './types';

const props = withDefaults(defineProps<InkSceneProps>(), {
  text: '', motif: 'auto', theme: 'light', renderer: 'auto', quality: 'auto',
  interactive: false, autoInk: true, active: true, textLayout: 'original',
});
const emit = defineEmits<{ ready: [engine: InkEngine]; status: [text: string]; error: [error: Error] }>();
const host = ref<HTMLElement>();
let engine: InkEngine | undefined;
let activated = true;

function running() {
  if (activated && props.active) engine?.resume();
  else engine?.pause();
}
function release() { engine?.destroy(); engine = undefined; }
function create() {
  release();
  if (!host.value) return;
  try {
    engine = new InkEngine({ container: host.value, bamboo: props.bamboo, theme: props.theme, renderer: props.renderer,
      quality: props.quality, interactive: props.interactive, autoInk: props.autoInk, textLayout: props.textLayout, fonts: props.fonts });
    engine.setMotif(props.motif); engine.setText(props.text); running();
    emit('ready', engine);
  } catch (error) {
    release(); emit('error', error instanceof Error ? error : new Error(String(error)));
  }
}
// 一次批量更新只处理一次；普通 props 不会触发 GPU 上下文重建。
watch(() => [props.renderer, props.quality, props.interactive, props.text, props.motif, props.theme, props.autoInk, props.active, props.textLayout] as const,
  (value, old) => {
    if (value[0] !== old[0] || value[1] !== old[1] || value[2] !== old[2]) { create(); return; }
    if (!engine) return;
    if (value[8] !== old[8]) engine.configure({ textLayout: props.textLayout });
    if (value[3] !== old[3]) engine.setText(props.text);
    if (value[4] !== old[4]) engine.setMotif(props.motif);
    if (value[5] !== old[5]) engine.setTheme(props.theme);
    if (value[6] !== old[6]) engine.configure({ auto: props.autoInk });
    running();
  }, { flush: 'post' });
watch(() => props.bamboo, bamboo => {
  engine?.configure({ bamboo: {
    view: bamboo?.view, mode: bamboo?.mode, breeze: bamboo?.breeze, reference: bamboo?.reference,
  } });
}, { deep: true, flush: 'post' });
watch(() => props.fonts, fonts => engine?.setFonts(fonts), { deep: true, flush: 'post' });
onMounted(create);
onActivated(() => { activated = true; running(); });
onDeactivated(() => { activated = false; running(); });
onBeforeUnmount(release);
function status(event: Event) { emit('status', (event as CustomEvent<string>).detail); }
defineExpose<InkSceneHandle>({ clear: () => engine?.clear(), dropInk: (x, y) => engine?.dropInk(x, y) });
</script>

<template>
  <div ref="host" class="ink-scene" :data-theme="theme" :style="{ pointerEvents: interactive ? 'auto' : 'none' }" @ink-status="status" />
</template>

<style scoped>
.ink-scene { position: relative; width: 100%; height: 100%; overflow: hidden; isolation: isolate; background: #f7f6f1; }
.ink-scene[data-theme="dark"] { background: #11171a; }
/* 只迁移原版场景纸纹；Header、搜索框及全局主题均由宿主负责。 */
.ink-scene::after { content: ''; position: absolute; inset: 0; z-index: 2; pointer-events: none; opacity: .16; mix-blend-mode: multiply;
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 140 140' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' opacity='.22' filter='url(%23n)'/%3E%3C/svg%3E"); }
.ink-scene[data-theme="dark"]::after { opacity: .13; mix-blend-mode: screen; }
</style>
