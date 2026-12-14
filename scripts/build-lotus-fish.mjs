// 从原生示例构建可用 file:// 打开的单页，保留示例的切换、输入和主题功能。
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'vite';

const scene = process.argv[2] ?? 'lotus-fish';
const phrase = new Map([['lotus-fish', '鱼戏莲叶'], ['shrimp', '群虾戏水'], ['horse', '骏马踏风']]).get(scene);
if (!phrase) throw new Error('Expected lotus-fish, shrimp or horse');
const target = `artifacts/${scene}.html`;

const { output } = await build({
  configFile: false,
  build: {
    target: 'es2022',
    write: false,
    assetsInlineLimit: Infinity,
    modulePreload: false,
    rollupOptions: { output: { inlineDynamicImports: true }, input: resolve('examples/vanilla/index.html') },
  },
});
const html = output.find((file) => file.fileName.endsWith('.html')).source;
const script = output.find((file) => file.type === 'chunk' && file.isEntry).code;
const style = output.find((file) => file.fileName.endsWith('.css')).source;
const offline = html
  .replace(/<title>.*?<\/title>/, `<title>墨息 · ${phrase}</title>`)
  .replace('value="荷叶听雨"', `value="${phrase}"`)
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + style + '</style>')
  .replace(
    /<script type="module"[^>]*><\/script>/,
    () => '<script type="module">' + script.replaceAll('</script', '<\\/script') + '</script>',
  );

await mkdir('artifacts', { recursive: true });
await writeFile(target, offline);
console.log(target);
