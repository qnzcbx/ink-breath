# Ink Breath · 墨息

墨息是一个可嵌入网页的互动水墨场景。写下几个字，让书法落在山水、竹影、梅枝或荷塘里。墨迹会自然洇开，也可以随指针移动而散开。

项目提供框架无关的 TypeScript 引擎和 Vue 3 组件，支持明暗主题。渲染模式设为 `auto` 时，WebGL 不可用会回退到 Canvas。

![墨息原生 Demo · 鱼戏莲叶](./screenshots/demo-light.png)

## 实际接入

墨息用在拾音的音乐搜索页里。搜索框和文字由拾音提供，墨息负责背后的水墨场景。

![墨息接入拾音 · 暗色模式](./screenshots/music-app-dark.png)

## 安装与 Vue 接入

将 `ink-breath-0.2.2.tgz` 放到项目根目录，再运行下面的命令。Vue 组件需要由宿主提供 Vue 3.5+。

```bash
pnpm add ./ink-breath-0.2.2.tgz
```

```vue
<script setup lang="ts">
import { InkScene } from 'ink-breath/vue';
import 'ink-breath/vue.css';
import 'ink-breath/fonts.css';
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
| `motif` | `auto`、`none`、`mountain`、`bamboo`、`plum`、`horse`、`boat`、`fish`、`shrimp`、`lotus`、`rain`、`lotus-fish`、`lotus-rain`，默认 `auto` |
| `bamboo` | 可选的竹景参数，见下方 `BambooOptions` |
| `theme` | `light` 或 `dark`，默认 `light` |
| `renderer` | `auto`、`webgl` 或 `canvas`，默认 `auto` |
| `quality` | `auto`、`low`、`medium` 或 `high`，默认 `auto` |
| `textLayout` | `original` 或 `top`，默认 `original` |
| `fonts` | 可选的 `chinese` 和 `latin` 字体 family 列表，按优先级排列 |
| `interactive` | 是否响应指针，默认 `false` |
| `autoInk` | 是否自动落墨，默认 `true` |
| `active` | 是否运行动画，默认 `true` |

组件会触发 `ready`、`status` 和 `error` 事件。可通过 `InkSceneHandle` 类型的模板 ref 调用 `clear()` 和 `dropInk(x?, y?)`。

组件卸载时会释放引擎，`KeepAlive` 失活时暂停、激活时恢复。更改 `renderer`、`quality` 或 `interactive` 会重建引擎。

### 常驻背景与触碰反馈

山、竹、梅、骏马、游鱼、墨虾和荷塘在入场渐显后保持原有浓淡，直到切换或清空场景。题字仍会随时间变淡，流体墨迹、山雾和水纹各自消散，不改变背景的透明度。

开启 `interactive` 时，轻点或划过山体会泛起一缕薄雾，约两秒后散去。触碰竹景会带动附近的叶片短暂偏转，竹竿和主枝保持稳定。雾与叶动都不擦除背景，即使未输入文字，显式指定的山、竹也能响应。划过书法仍可拂去文字，轻点留白仍可落墨。

### 疏竹曳影

选择 `bamboo` 或在自动模式下输入“疏竹曳影”即可显示竹景。Vanilla 示例的设置面板会在竹景出现后显示构图、画法与微风开关。

```vue
<InkScene motif="bamboo" text="疏竹曳影" :bamboo="{ view: 'home', mode: 'ink', breeze: true }" />
```

Vue 属性与 Core 构造参数均接受 `BambooOptions`。Core 可用 `ink.configure({ bamboo: { breeze: false } })` 单独关闭微风。Vue 替换整个对象时省略的字段恢复默认值。

| 字段 | 行为 |
| --- | --- |
| `view` | 默认 `home`，按容器尺寸在左侧或下方留出竹景。独立视图 `study`、`close`、`compare` 分别用于观竹、近观、对照，宿主可自行隐藏前景内容 |
| `mode` | 默认 `ink`，另有 `axis` 骨架和 `shape` 轮廓 |
| `breeze` | 默认 `true`。控制笔墨模式下的自然微风，关闭后仍可触碰叶片。系统开启减少动态效果时叶片保持静止 |
| `reference` | 对照时加载的原稿地址，按 V3 的 1672 × 941 画幅裁出左侧竹景。省略时对照回退为观竹 |

竹景使用 V3 的控制点与程序笔刷。缓存的静态墨稿由各实例共享，叶片摆动、山雾和主题由各自的引擎管理。调用 `pause()`、隐藏页面或使组件失活会暂停动画。

### 梅枝映雪

点击首页的「梅枝映雪」试写词，或在自动模式输入「梅花」「寒梅」「梅林」等含梅的题句。只写「雪」不会触发梅景。同时出现山、竹、鱼、荷或雨等明确意象时，沿用这些意象的优先级。需要指定梅景时，Vue 使用 `<InkScene motif="plum" text="疏影横斜" />`，Core 调用 `ink.setMotif('plum')`，也可留空题句。

墨梅沿用 V1 的枝干、花瓣和笔刷模型。明暗主题各自生成并缓存一张透明画稿，实例共享底稿，尺寸变化时按容器重新取景。梅枝与花朵保持静止，指针不会擦去它们。留白仍可落墨，书法可拂去。切换意象、清空或销毁会移除梅景图层。

### 鱼游浅底

在 [Vanilla 首页](http://127.0.0.1:5173/examples/vanilla/) 点「鱼游浅底」，或通过 `ink.setMotif('fish')`、`<InkScene motif="fish" text="鱼游浅底" />` 固定游鱼。桌面以一尾浓墨主鱼带两尾小锦鲤，左岸点水草，浮萍散在水面两侧。宽度不超过 600px 的竖屏只画两尾，放大鱼身、隐去水草并保留右下角的浮萍。

鱼的中轴按弧长分成 96 段。每段沿切线前进，截面从吻端和肩腹渐次收至尾柄。墨斑、飞白和细小沉墨只生成一次，绘制时按弧长和离轴距离跟随鱼身。俯视下可见一对胸鳍、一对腹鳍、沿背线展开的一片淡背鳍和一片分成两叶的尾鳍。主鱼收短尾锋，左下锦鲤沿稍低的水层游动，短屏会为摆尾留出距离。

鱼各自按不同节奏轻划、滑行、悬停。主黑鱼约每 16～28 秒浮首一次，吻端放出两三颗气泡。气泡从释放时的位置独立上浮，暂停时和鱼一起停住。鼠标或手指划过鱼身和尾鳍时，尾柄轻摆一次。持续按住不会反复触发，也不会改变游线。

岸草沿叶轴提按，折面与草根分别用断笔和湿墨处理。草叶、浮萍和浅水碎光按明暗主题缓存，动态水纹跟随鱼身。Canvas 和 WebGL 都保留墨色和朱砂的区别。

构图参考项目的「墨息鱼游浅底」画稿。留白取意于[八大山人的鱼石题材](https://www.metmuseum.org/art/collection/search/41491)和[北京画院介绍的齐白石《鱼》](https://www.bjaa.com.cn/news.html?clg=9&hcs=1&news=3269)。三尾的疏密关系也参考了[李苦禅《三鱼图》《游鱼图》图录](https://www.sohu.com/a/206709528_167639)。场景由程序绘制，运行时不加载参考图。

### 鱼戏莲叶

首页点「鱼戏莲叶」，或使用 `ink.setMotif('lotus-fish')`、`<InkScene motif="lotus-fish" text="鱼戏莲叶" interactive />`。这组鱼与「鱼游浅底」共用中轴、鳍和触碰摆尾。墨色集中在鱼头和肩背，鱼腹与尾梢渐淡。近处大鱼缓缓摆尾，中间一尾斜向上游，最小一尾摆尾稍快，潜到卷叶下方再从叶尖旁游出。触碰卷叶会让叶面轻轻回弹，水面泛起涟漪。

桌面留三尾鱼，竖屏平板和手机留两尾。宽度不超过 600px 的竖屏优先保留中间斜向上游的鱼和穿过卷叶的小鱼。鱼、卷叶与触点共用 `PondComposition.ts` 的画稿坐标。短屏略收中鱼尾梢，并下移绕叶小鱼的游线。

远山、岸树、荷影与卷叶分别按明暗主题缓存。鱼层先画两岸和荷影，再画鱼身。水中的叶影和梗影由断续横笔铺成，随水波轻轻错动。上层的卷叶、花苞、贴水浮叶和底部近叶遮住经过的鱼。入场与触碰涟漪结束后，荷层停止重绘，游鱼和水影继续活动。参考图只用于构图，运行时不加载。

暗色莲池以银灰分染卷叶与鱼背，花尖点淡胭脂。水纹在两端收淡，荷梗倒影随水断续。题字静置后仍保留较深的笔迹，划过时可继续拂散。

运行 `node scripts/build-lotus-fish.mjs` 生成可离线打开的 `artifacts/lotus-fish.html`，默认显示「鱼戏莲叶」。运行 `python scripts/verify-lotus-fish.py` 通过 Playwright 检查离线加载、场景切换、荷叶触碰和明暗主题。各尺寸截图及穿叶过程保存在 `test-results/pond/`。

### 骏马踏风

点击首页「骏马踏风」，或在自动模式下输入含「马」「馬」「骏」「駿」的题句即可切换。也可用 `ink.setMotif('horse')` 或 `<InkScene motif="horse" text="骏马踏风" />` 固定意象，保留自定义题字。

奔马由关节、肌理笔路和毛束构成，明暗两套墨稿分别缓存。桌面左侧绘马、右侧题字，紧凑布局把题字移到上方，奔马和风草收在下方。鬃尾细束、草叶和蹄下墨屑随引擎时钟轻动，开启系统「减少动态效果」后保持静止。

V2 沿用 V1 的骨链、轮廓与毛束。对照[中国美术馆展出的《奔马图》](https://www.namoc.cn/namoc/zhanlan/202309/9d662fda81f0441b8ec9531a7dde05ec.shtml)和[四川美术馆收录的《群马》](https://zhmsg.cd168.cn/Mobile/Center/WorkFomousInfo/108)，把浓墨集中在颈下、胸前和关节，肩背多留纸白。`horseArt.js` 中的 `washes` 按各部位原有肌肉笔路的顺序控制用墨量。鬃尾由 `InkBrush.sweep` 顺毛束分锋，`rake` 补出断续的干笔。改笔墨时可以单独调整这些参数。

本地保有 `tasks/assets/ink-horse-v1.html` 时，启动开发服务器后执行 `python scripts/compare-horse.py`，可核对两版曲面、肌肉和毛束的控制点。脚本在 `test-results/horse-v2/` 输出同构图对照、局部近观与计时记录。计时分别覆盖首次绘制马身和风层提交绘制指令的耗时，不含整页合成。

运行 `pnpm dev --port 5173` 后执行 `python scripts/verify-horse.py`，可检查首页切换、响应式布局、风层和资源清理。截图写入 `test-results/horse-live/`。执行 `node scripts/build-lotus-fish.mjs horse` 可生成默认展示骏马的离线首页 `artifacts/horse.html`。

### 群虾戏水

在首页点「群虾戏水」，或输入「墨虾戏水」「蝦戏清波」等含「虾」「蝦」的题句。鱼虾同句沿用鱼景。固定虾景可调用 `ink.setMotif('shrimp')`，Vue 使用 `<InkScene motif="shrimp" text="群虾戏水" interactive />`。

桌面沿左侧和下方布置五只虾，紧凑布局改为三只，保留近岸草石。虾头、六节腹甲、尾扇和岸景按明暗主题缓存。长须和尾节各自缓动，触碰虾身会轻轻退游。开启系统的减少动态效果选项后，墨虾和水纹保持静止。

运行 `node scripts/build-lotus-fish.mjs shrimp` 可将同一首页打包为 `artifacts/shrimp.html`，离线打开即显示墨虾。启动 `pnpm dev --port 5173` 后运行 `python scripts/verify-shrimp.py`，检查离线加载、场景切换、交互和资源清理。明暗截图保存在 `test-results/shrimp/`。

### 小屏题字

山、竹、梅、马、鱼、虾、荷雨和鱼莲共用 `src/core/sceneLayout.ts`。按宿主尺寸判断，宽度不超过 850px、高度不超过 500px，或宽度不超过 1024px 的竖屏，题字均横排在品牌与招呼语之间。各意象独立计算下方景物的大小和锚点。常规桌面继续使用竖排题字，`textLayout="top"` 仍可显式指定顶部布局。

运行 `pnpm dev --port 5173` 后执行 `python scripts/verify-fish.py`。脚本在六种尺寸下检查八个意象的实际字形边界，在五种尺寸下分别采样 240 帧，检查小鱼绕叶一周时的鱼体遮挡。另在四种尺寸下分别采样 800 帧，检查自然游动和指针扰动时主鱼与左下锦鲤的轮廓间距。默认将间距记录、明暗主题截图和 200 帧游动画面保存至 `test-results/fish09/`，可通过 `INK_VERIFY_OUTPUT` 指定输出目录。

`python scripts/verify-fish-motion.py` 会从 Vanilla 首页的实际 Canvas 采集 31 秒的连续画面，以每秒 20 帧写入 `test-results/swim13/frames/`。红圈仅标出测试触点。脚本还检查轻触、快速划过、持续接触、场景切换和暂停恢复。

### 荷叶听雨

运行 `pnpm dev --port 5194`，打开 [Vanilla 首页](http://127.0.0.1:5194/examples/vanilla/) 即可预览。原生示例默认填入「荷叶听雨」。自动识别也支持「莲塘细雨」等同时写到荷塘和雨的题句。「荷叶」「荷花」「莲花」「荷塘」与 `lotus` 共用听雨的静态底稿，可触水起纹，不自动降雨或滴水。纯雨不绘荷景。自动识别只选一个场景，题字保留原文。「山荷」只显示山景，「竹荷」只显示竹景，「鱼荷雨」只显示「鱼戏莲叶」。

```vue
<InkScene motif="lotus-rain" text="荷叶听雨" theme="light" />
```

Core 可调用 `ink.setMotif('lotus-rain')` 固定荷景，题字可以更换或留空。桌面在右侧落款，窄屏在顶部横排。卷叶、花瓣、淡墨水气和水面碎笔由 Canvas 生成，明暗主题分别缓存。参考图只用于推敲构图和浓淡，运行时无需加载图片。叶尖蓄水后滴落，指针拂过水面也会激起浅纹。开启系统的减少动态效果后，细雨、露珠和涟漪保持静止。

画稿控制点在 `src/core/motifs/lotusRainModel.js`，笔刷和分层合成在 `lotusRainArt.js`，取景、缓存和雨滴时序在 `LotusRain.ts`。保留开发服务器运行，执行 `python scripts/verify-lotus-rain.py` 可检查多实例、主题切换、减少动态效果和首页留白，截图写入 `test-results/lotus-rain/`。

### 框架无关 Core

Core 不依赖 Vue。下面的例子假设页面上已有一个带宽高的 `#ink-stage` 容器。

```ts
import { InkEngine } from 'ink-breath';
import 'ink-breath/fonts.css';

const host = document.querySelector<HTMLElement>('#ink-stage')!;
const ink = new InkEngine({ container: host, renderer: 'auto', theme: 'light' });

ink.setText('山水有清音');
ink.setMotif('mountain');

// 页面或组件销毁时调用。
ink.destroy();
```

引擎还提供 `setTheme`、`configure`、`resize`、`dropInk`、`clear`、`pause`、`resume` 和只读的 `stats`。浏览器需要支持 Canvas、ResizeObserver 等 DOM API。显式指定 `webgl` 时，初始化失败会抛错。

可选入口 `ink-breath/fonts.css` 提供马善政楷书和 Allura 的本地 WOFF2。中文缺失字形依次交给系统行楷、楷体及浏览器回退。Core 可通过构造参数 `fonts` 或 `setFonts({ chinese: ['自定义中文字体'], latin: ['自定义拉丁字体'] })` 调整优先级。Vue 的 `fonts` 属性使用同一配置。字体就绪后，墨息会重绘当前文字并保留场景进度。两套字体的 SIL OFL 1.1 原文随包放在 `src/fonts/`。

## 开发与验证

以下命令用于维护项目，普通接入不需要运行。浏览器验证脚本需要 Python 3、Playwright 和可用的 Chromium。

```bash
pnpm build
pnpm test            # 原生浏览器验证
pnpm test:vue        # Vue 组件验证
pnpm test:text       # 文本布局验证
pnpm verify:package  # 打包、安装并构建 Vue 消费端
```

从源码验证 Vue 消费端时，先在仓库根目录运行 `pnpm build` 和 `pnpm verify:package`。如需手动查看示例，用 `pnpm pack --pack-destination artifacts` 生成示例引用的包，再进入 `examples/vue-consumer/` 安装依赖并运行 `pnpm dev`。

## 许可证

本项目代码采用 [MIT License](./LICENSE)。

### 轻舟入梦

点击「轻舟入梦」，或使用 `ink.setMotif('boat')`、`<InkScene motif="boat" text="一叶扁舟" />`。自动模式优先识别「舟」「船」，如「渔舟唱晚」「轻舟过万重山」，题字保留原文。轻触船身会轻摇，点附近水面只起淡纹。系统减少动态时静止。
