# Ink Breath · 墨息

墨息是一个可嵌入网页的互动水墨场景。写下几个字，让书法落在山水、竹影或荷塘里。墨迹会自然洇开，也可以随指针移动而散开。

项目提供框架无关的 TypeScript 引擎和 Vue 3 组件，支持明暗主题。渲染模式设为 `auto` 时，WebGL 不可用会回退到 Canvas。

![墨息原生 Demo · 鱼戏莲叶](./screenshots/demo-light.png)

## 实际接入

墨息用在拾音的音乐搜索页里。搜索框和文字由拾音提供，墨息负责背后的水墨场景。

![墨息接入拾音 · 暗色模式](./screenshots/music-app-dark.png)

## 安装与 Vue 接入

从 [GitHub Releases](https://github.com/qnzcbx/ink-breath/releases) 的 **Assets** 下载 `ink-breath-0.2.1.tgz`，放到你的项目根目录，再运行下面的命令。Vue 组件需要由宿主提供 Vue 3.5+。

```bash
pnpm add ./ink-breath-0.2.1.tgz
```

```vue
<script setup lang="ts">
import { InkScene } from 'ink-breath/vue';
import 'ink-breath/vue.css';
</script>

<template>
  <div class="scene-container">
    <InkScene text="鱼戏莲叶" motif="lotus-fish" theme="light" interactive />
  </div>
</template>

<style scoped>
.scene-container {
  position: relative;
  width: 100%;
  height: 480px;
}
</style>
```

容器需要有实际宽高。开启 `interactive` 后，移动指针就能与水墨互动。只需要背景动画时可以省略它。

更多用法见 [Vue 消费端示例](./examples/vue-consumer/src/App.vue)。

## 本地运行 Demo

克隆仓库后，在根目录使用 Node.js 22.12+ 和 pnpm 10.11.0。

```bash
pnpm install --frozen-lockfile
pnpm dev
```

打开终端显示的本地地址，再访问 `/examples/vanilla/`。可以试写文字、切换明暗主题，或移动指针看墨迹消散。

## API

### Vue 组件

| 属性 | 行为与默认值 |
| --- | --- |
| `text` | 要显示的文字，默认空字符串 |
| `motif` | `auto`、`none`、`mountain`、`bamboo`、`fish`、`lotus`、`rain`、`lotus-fish`，默认 `auto` |
| `theme` | `light` 或 `dark`，默认 `light` |
| `renderer` | `auto`、`webgl` 或 `canvas`，默认 `auto` |
| `quality` | `auto`、`low`、`medium` 或 `high`，默认 `auto` |
| `textLayout` | `original` 或 `top`，默认 `original` |
| `interactive` | 是否响应指针，默认 `false` |
| `autoInk` | 是否自动落墨，默认 `true` |
| `active` | 是否运行动画，默认 `true` |

组件会触发 `ready`、`status` 和 `error` 事件。可通过 `InkSceneHandle` 类型的模板 ref 调用 `clear()` 和 `dropInk(x?, y?)`。

组件卸载时会释放引擎，`KeepAlive` 失活时暂停、激活时恢复。更改 `renderer`、`quality` 或 `interactive` 会重建引擎。

### 框架无关 Core

Core 不依赖 Vue。下面的例子假设页面上已有一个带宽高的 `#ink-stage` 容器。

```ts
import { InkEngine } from 'ink-breath';

const host = document.querySelector<HTMLElement>('#ink-stage')!;
const ink = new InkEngine({ container: host, renderer: 'auto', theme: 'light' });

ink.setText('山水有清音');
ink.setMotif('mountain');

// 页面或组件销毁时调用。
ink.destroy();
```

引擎还提供 `setTheme`、`configure`、`resize`、`dropInk`、`clear`、`pause`、`resume` 和只读的 `stats`。浏览器需要支持 Canvas、ResizeObserver 等 DOM API。显式指定 `webgl` 时，初始化失败会抛错。字体不可用时会使用后备字体。

## 开发与验证

以下命令用于维护项目，普通接入不需要运行。浏览器验证脚本需要 Python 3、Playwright 和可用的 Chromium。

```bash
pnpm build
pnpm test            # 原生浏览器验证
pnpm test:vue        # Vue 组件验证
pnpm test:text       # 文本布局验证
pnpm verify:package  # 打包、安装并构建 Vue 消费端
```

从源码验证 Vue 消费端时，先在仓库根目录运行 `pnpm build` 和 `pnpm verify:package`。如需手动查看示例，再进入 `examples/vue-consumer/` 运行 `pnpm dev`。

## 许可证

本项目代码采用 [MIT License](./LICENSE)。
