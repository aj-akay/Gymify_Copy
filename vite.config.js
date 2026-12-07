import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig(({ command, mode, isPreview }) => ({
  base: '/',
  plugins: [react(), tailwindcss()],
  define: {
    __GYMIFY_DEMO__: JSON.stringify(command === 'serve' && !isPreview
      && loadEnv(mode, process.cwd(), 'VITE_').VITE_DEMO_MODE === 'true'),
  },
  server: {
    host: '0.0.0.0',
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:4000',
        changeOrigin: true,
      },
    },
  },
}));
