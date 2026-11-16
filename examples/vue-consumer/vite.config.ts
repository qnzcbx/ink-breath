import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
// 独立消费方：无指向 Ink Breath 源码的 alias 或 server.fs 放行。
export default defineConfig({ plugins: [vue()], server: { host: '127.0.0.1' } });
