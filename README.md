# Ink Breath · 墨息

墨息是一个可嵌入网页的互动水墨组件。写下几个字，让书法落在山水、竹影、梅枝或荷塘里。墨迹自然洇开，景物随风、水与指尖轻轻流动。

![墨息 · 鱼戏莲叶](./screenshots/demo-light.png)

- 框架无关的 TypeScript 引擎，提供 Vue 3 组件。
- 九种水墨意象，支持文字自动识别与手动切换。
- 交互式书法、流体洇墨、明暗主题与响应式布局。
- 支持 WebGL 渲染及 Canvas 自动回退，尊重系统的减少动态效果设置。

景物由 [Ink Verse · 墨韵](https://github.com/qnzcbx/ink-verse) 统一提供，墨息负责文字识别、书法、交互式洇墨与场景合成。安装墨息时会自动安装墨韵，无需额外配置。

## 安装

```bash
npm install ink-breath
# 或
pnpm add ink-breath
```

### Vue 3

需要 Vue 3.5+。宿主容器需具有实际宽高。

```vue
<script setup lang="ts">
import { InkScene } from 'ink-breath/vue';
import 'ink-breath/vue.css';
import 'ink-breath/fonts.css';
</script>

<template>
  <div style="position: relative; width: 100%; height: 480px">
    <InkScene text="鱼戏莲叶" motif="lotus-fish" interactive />
  </div>
</template>
```

### TypeScript / Vanilla

核心引擎不依赖 Vue。假设页面已有带实际宽高的 `#ink-stage` 容器：

```ts
import { InkEngine } from 'ink-breath';
import 'ink-breath/fonts.css';

const ink = new InkEngine({
  container: document.querySelector<HTMLElement>('#ink-stage')!,
  renderer: 'auto',
  theme: 'light',
  interactive: true,
});

ink.setText('山水有清音');
ink.setMotif('mountain');

// 页面或组件销毁时调用 ink.destroy()。
```

## 水墨意象

| 意象 | `motif` |
| --- | --- |
| 山有清风 | `mountain` |
| 疏竹曳影 | `bamboo` |
| 梅枝映雪 | `plum` |
| 鱼游浅底 | `fish` |
| 荷叶听雨 | `lotus-rain` |
| 鱼戏莲叶 | `lotus-fish` |
| 群虾戏水 | `shrimp` |
| 骏马踏风 | `horse` |
| 轻舟入梦 | `boat` |

`auto` 根据文字选择意象（默认），`none` 清除景物，`lotus` 为无自动降雨的荷景，`rain` 为独立雨景。显式选择意象时，仍可自由设置题字。

## API

### InkScene 属性

| 属性 | 默认值 | 说明 |
| --- | --- | --- |
| `text` | `''` | 题字内容 |
| `motif` | `auto` | 水墨意象 |
| `theme` | `light` | `light` / `dark` |
| `renderer` | `auto` | `auto` / `webgl` / `canvas` |
| `quality` | `auto` | `auto` / `low` / `medium` / `high` |
| `interactive` | `false` | 指针互动 |
| `autoInk` | `true` | 自动落墨 |
| `active` | `true` | 动画运行状态 |
| `textLayout` | `original` | `original` / `top` |
| `fonts` | — | 自定义中、英文字体优先级 |
| `bamboo` | — | 可选竹景参数 `BambooOptions` |

组件提供 `ready`、`status`、`error` 事件，并通过 `InkSceneHandle` 暴露 `clear()` 和 `dropInk(x?, y?)`。卸载时自动释放引擎，支持 KeepAlive 暂停与恢复。

### InkEngine

- 场景与文字：`setText()`、`setMotif()`、`setTheme()`、`setFonts()`、`configure()`。
- 交互：`dropInk()`、`clear()`。
- 生命周期：`resize()`、`pause()`、`resume()`、`destroy()`。
- 运行状态：只读 `stats`。

`ink-breath/fonts.css` 为可选字体入口，内置马善政楷书与 Allura（SIL OFL 1.1）。生产部署时请保留构建工具生成的全部动态分块。

## 实际接入

墨息已用于拾音的音乐搜索页。宿主负责搜索框与前景内容，墨息提供互动水墨背景。

![墨息 × 拾音 · 暗色模式](./screenshots/music-app-dark.png)

## 本地开发

需要 Node.js 22.12+ 与 pnpm 10.11.0。

```bash
pnpm install --frozen-lockfile
pnpm dev
```

访问终端显示的地址下的 `/examples/vanilla/`，体验试写、意象切换和明暗主题。

更多用法见 [Vue 消费端示例](./examples/vue-consumer/src/App.vue)。

## 许可证

[MIT License](./LICENSE)
