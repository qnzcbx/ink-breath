# Ink Breath · 墨息

可嵌入网页的动态水墨场景组件。核心引擎使用 TypeScript 和 Canvas / WebGL，支持书法文字、山水、竹、鱼、荷与雨等意象；提供独立 Core API 和 Vue 3 包装。渲染器可自动回退到 Canvas，主题、质量、交互和动画状态由宿主控制。

![墨息原生 Demo · 鱼戏莲叶](./screenshots/demo-light.png)

## 实际接入

墨息作为拾音搜索页的互动背景，下面是暗色模式的实际效果。

![墨息接入拾音 · 暗色模式](./screenshots/music-app-dark.png)

## 快速运行

需要 Node.js 22.12+、pnpm 10.11.0 和 Python 3（运行验证脚本时）。在 Git Bash 或 PowerShell 中：

```bash
pnpm install --frozen-lockfile
pnpm dev
```

按终端输出的本地地址，访问 `/examples/vanilla/` 打开原生演示。

## Vue 接入

项目通过本地 tgz 交付时，安装对应版本的包，并由宿主提供 Vue 3.5+：

```bash
pnpm add ./ink-breath-0.2.1.tgz
```

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { InkScene, type InkSceneHandle } from 'ink-breath/vue';
import 'ink-breath/vue.css';

const scene = ref<InkSceneHandle>();
const text = ref('山水有清音');
</script>

<template>
  <div class="scene-container">
    <InkScene ref="scene" :text="text" motif="lotus-fish" theme="light" />
  </div>
</template>

<style scoped>
.scene-container { position: relative; width: 100%; height: 480px; }
</style>
```

宿主需要为容器提供有效宽高。`InkScene` 的主要属性：

| 属性 | 取值 / 默认值 |
| --- | --- |
| `text` | 文字，默认空字符串 |
| `motif` | `auto`、`none`、`mountain`、`bamboo`、`fish`、`lotus`、`rain`、`lotus-fish`；默认 `auto` |
| `theme` | `light` / `dark`，默认 `light` |
| `renderer` | `auto` / `webgl` / `canvas`，默认 `auto` |
| `quality` | `auto` / `low` / `medium` / `high`，默认 `auto` |
| `textLayout` | `original` / `top`，默认 `original` |
| `interactive` | 是否响应指针，默认 `false` |
| `autoInk` | 是否自动落墨，默认 `true` |
| `active` | 是否运行动画，默认 `true` |

组件提供 `ready`、`status`、`error` 事件，ref 提供 `clear()` 和 `dropInk(x?, y?)`。组件卸载时释放引擎；在 KeepAlive 中失活时暂停、重新激活时恢复。`renderer`、`quality` 或 `interactive` 改变会重建引擎。

完整示例位于 [examples/vue-consumer](examples/vue-consumer/src/App.vue)。该示例安装 `artifacts/` 下的本地包；先执行 `pnpm build` 和 `pnpm verify:package` 生成并安装包，再进入示例目录执行 `pnpm dev`。

## 框架无关 Core

```ts
import { InkEngine } from 'ink-breath';

const host = document.querySelector<HTMLElement>('#ink-stage')!;
const ink = new InkEngine({ container: host, renderer: 'auto', theme: 'light' });
ink.setText('山水有清音');
ink.setMotif('mountain');
// 页面或组件销毁时：
ink.destroy();
```

`InkEngine` 还提供 `setTheme`、`configure`、`resize`、`dropInk`、`clear`、`pause`、`resume` 和只读 `stats`。Core 入口不要求 Vue；Vue 入口需要同时导入 `ink-breath/vue.css`。浏览器需要支持 Canvas、ResizeObserver 等 DOM API；显式指定 `webgl` 时，WebGL 初始化失败会抛错，`auto` 则回退 Canvas。字体不可用时使用后备字体。

## 目录与验证

- `src/core/`：场景、渲染器、书法和意象引擎。
- `src/vue/`：Vue 组件及公开类型。
- `examples/vanilla/`：原生演示入口。
- `examples/vue-consumer/`：通过安装包接入的 Vue 示例。
- `scripts/`：浏览器、文本布局、Vue 和打包验证工具。
- `artifacts/`：可交付的本地包。
- `notes/`：阶段报告和验证资料；`tasks/`：任务与只读参考素材。

```bash
pnpm build
pnpm test                # 原生浏览器验证
pnpm test:vue            # Vue 组件验证
pnpm test:text           # 文本布局验证
pnpm verify:package      # 打包、安装并构建消费端
```

浏览器验证脚本依赖本机 Python 的 Playwright 及可用的 Chromium；运行前请按本机环境安装。`verify:package` 会更新 `artifacts/` 中的包、示例消费端的本地包依赖及 `test-results/package-verification/` 验证输出；历史截图和资料位于 `notes/verification/`。

`musicdl-lab/web` 当前通过 `vendor/ink-breath-0.2.1.tgz` 引用此包，首页使用 `ink-breath/vue` 和 `ink-breath/vue.css`。本项目重新构建不会自动更新该副本；需要升级时应明确替换包并在消费项目验证。
