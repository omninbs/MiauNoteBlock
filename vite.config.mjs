import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// 构建 Vue 浮层组件为独立 IIFE 包。
// 源码: src/static/vue/  产物: src/static/vue/dist/
export default defineConfig({
  plugins: [vue()],
  // 产物运行在浏览器里, 构建时把 NODE_ENV 静态化
  define: {
    'process.env.NODE_ENV': '"production"',
    __VUE_OPTIONS_API__: 'true',
    __VUE_PROD_DEVTOOLS__: 'false',
  },
  build: {
    outDir: 'src/static/vue/dist',
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: {
      entry: 'src/static/vue/main.js',
      name: 'WebNBSVueBundle',
      formats: ['iife'],
      fileName: () => 'app.js',
    },
    rollupOptions: {
      output: { assetFileNames: 'app.[ext]' },
    },
  },
});
