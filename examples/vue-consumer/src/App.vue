<script setup lang="ts">
import { ref, reactive, nextTick } from 'vue';
import { InkScene, type InkSceneHandle } from 'ink-breath/vue';
import type { BambooOptions, InkEngine, Motif, Theme, Renderer, Quality } from 'ink-breath';

const settings = reactive({ text: '', motif: 'lotus-fish' as Motif, theme: 'light' as Theme,
  bamboo: { mode: 'ink', view: 'home', breeze: true } as BambooOptions,
  renderer: 'auto' as Renderer, quality: 'medium' as Quality, interactive: false, autoInk: true, active: true });
const mounted = ref(true), cached = ref(true), local = ref(false), secondary = ref(false);
const scene = ref<InkSceneHandle>();
const readyCount = ref(0), clicks = ref(0), status = ref('等待落墨'), errors = ref<string[]>([]);
const instances = new Map<string, InkEngine>();
function ready(id: string, ink: InkEngine) { instances.set(id, ink); readyCount.value++; }
function error(error: Error) { errors.value.push(error.message); }
function theme() { settings.theme = settings.theme === 'light' ? 'dark' : 'light'; }
function snapshot() { return [...instances].map(([id, engine]) => ({ id, ...engine.stats })); }
// 只在验收 URL 启用，正式组件不暴露任何 window 单例。
if (new URLSearchParams(location.search).has('test')) Object.assign(window, {
  consumer: { settings, mounted, cached, local, secondary, instances, snapshot,
    update: async (values: Partial<typeof settings>) => { Object.assign(settings, values); await nextTick(); },
    toggle: async (key: 'mounted' | 'cached' | 'local' | 'secondary', value: boolean) => {
      ({ mounted, cached, local, secondary })[key].value = value; await nextTick();
    },
    clear: () => scene.value?.clear(), drop: (x: number, y: number) => scene.value?.dropInk(x, y),
  },
});
</script>

<template>
  <main class="consumer" :data-theme="settings.theme">
    <div class="scene-host" :class="{ local }" data-testid="host">
      <KeepAlive v-if="mounted">
        <InkScene v-if="cached" ref="scene" v-bind="settings" @ready="ready('main', $event)" @status="status = $event" @error="error" />
      </KeepAlive>
    </div>
    <section class="controls">
      <p class="kicker">INK BREATH / VUE CONSUMER</p><h1>一池墨色，独立装入 Vue。</h1>
      <label>书法文字 <input v-model="settings.text" placeholder="写下心中所念"></label>
      <label>意象 <select v-model="settings.motif"><option>auto</option><option>none</option><option>lotus-fish</option><option>lotus-rain</option><option>fish</option><option>shrimp</option><option>lotus</option><option>rain</option><option>mountain</option><option>bamboo</option><option>plum</option></select></label>
      <template v-if="settings.motif === 'bamboo'">
        <label>构图 <select v-model="settings.bamboo.view"><option value="home">首页</option><option value="study">观竹</option><option value="close">近观</option></select></label>
        <label>画法 <select v-model="settings.bamboo.mode"><option value="ink">笔墨</option><option value="axis">骨架</option><option value="shape">轮廓</option></select></label>
        <label><input v-model="settings.bamboo.breeze" type="checkbox">竹叶微风</label>
      </template>
      <label>渲染 <select v-model="settings.renderer"><option>auto</option><option>webgl</option><option>canvas</option></select></label>
      <label>质量 <select v-model="settings.quality"><option>medium</option><option>high</option><option>low</option><option>auto</option></select></label>
      <div class="actions">
        <button @click="theme">切换主题</button><button @click="settings.active = !settings.active">{{ settings.active ? '暂停' : '恢复' }}</button>
        <button @click="local = !local">{{ local ? '全屏容器' : '局部容器' }}</button><button @click="cached = !cached">{{ cached ? 'KeepAlive 失活' : 'KeepAlive 激活' }}</button>
        <button @click="mounted = !mounted">{{ mounted ? '销毁组件' : '重新挂载' }}</button><button @click="secondary = !secondary">第二实例</button>
        <button @click="scene?.clear()">净水</button><button @click="scene?.dropInk(.25, .7)">滴墨</button>
        <button data-testid="click" @click="clicks++">普通按钮 · {{ clicks }}</button>
      </div>
      <p class="status" data-testid="status">{{ status }} · 创建 {{ readyCount }} 次</p>
      <p v-for="(message, i) in errors" :key="i" role="alert">{{ message }}</p>
    </section>
    <aside v-if="secondary" class="secondary">
      <InkScene text="竹影入窗" motif="bamboo" renderer="canvas" :auto-ink="false" @ready="ready('secondary', $event)" @error="error" />
    </aside>
  </main>
</template>

<style>
/* 仅消费示例的宿主样式，不随 Ink Breath 发布。 */
body { margin: 0; font-family: "Noto Serif SC", serif; }
.consumer { position: relative; min-height: 100svh; color: #292f2b; }
.scene-host { position: absolute; inset: 0; height: 100svh; }
.scene-host.local { position: relative; width: min(768px, 100%); height: 560px; }
.controls { position: relative; z-index: 3; padding: 40px; max-width: 540px; pointer-events: none; }
.kicker { letter-spacing: .2em; font: 11px Georgia,serif; }
h1 { font-weight: 400; font-size: 27px; }
label { display: inline-flex; align-items: center; gap: 8px; margin: 5px 12px 5px 0; font-size: 12px; }
input,select,button { pointer-events: auto; font: inherit; color: inherit; background: #f7f6f1cc; border: 1px solid #89908966; border-radius: 8px; padding: 9px 12px; }
input { max-width: 180px; } .actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 15px; }
button { cursor: pointer; } .status { font-size: 11px; opacity: .7; }
.consumer[data-theme="dark"] { color: #e5e6df; } .consumer[data-theme="dark"] :is(input,select,button) { background: #1d2526dd; }
.secondary { position: relative; width: min(400px,100%); height: 320px; margin: 24px; }
@media(max-width:600px) { .controls { padding: 24px; } h1 { font-size: 21px; } .secondary { margin: 0; } }
/* 视觉验收时只隐藏演示控件，场景仍由真实安装的组件绘制。 */
html[data-capture="true"] .controls { visibility: hidden; }
</style>
