// 从原生示例构建可用 file:// 打开的单页，保留示例的切换、输入和主题功能。
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'vite';

const { output } = await build({
  configFile: false,
  build: {
    target: 'es2022',
    write: false,
    assetsInlineLimit: Infinity,
    modulePreload: false,
    rollupOptions: { input: resolve('examples/vanilla/index.html') },
  },
});
const html = output.find((file) => file.fileName.endsWith('.html')).source;
const script = output.find((file) => file.type === 'chunk' && file.isEntry).code;
const style = output.find((file) => file.fileName.endsWith('.css')).source;
const offline = html
  .replace(/<title>.*?<\/title>/, '<title>墨息 · 鱼戏莲叶</title>')
  .replace('value="荷叶听雨"', 'value="鱼戏莲叶"')
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + style + '</style>')
  .replace(
    /<script type="module"[^>]*><\/script>/,
    () => '<script type="module">' + script.replaceAll('</script', '<\\/script') + '</script>',
  );

await mkdir('artifacts', { recursive: true });
await writeFile('artifacts/lotus-fish.html', offline);
console.log('artifacts/lotus-fish.html');
