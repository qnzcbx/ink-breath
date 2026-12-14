import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { resolve } from 'node:path';
export default defineConfig(({ mode }) => ({
  plugins: [vue()],
  optimizeDeps: { include: ['vue'], exclude: ['ink-verse'] },
  server: { host: '127.0.0.1' },
  build: mode === 'library' ? {
    target: 'es2022', outDir: 'dist',
    lib: { entry: { index: 'src/main.ts', vue: 'src/vue/index.ts' }, formats: ['es'], fileName: (_format, name) => `${name}.js`, cssFileName: 'vue' },
    rollupOptions: { external: ['vue', 'ink-verse/adapter'] },
  } : { target: 'es2022', outDir: 'demo-dist', rollupOptions: { input: resolve(__dirname, 'examples/vanilla/index.html') } },
}));
