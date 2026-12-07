import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/openskin': {
        target: 'https://api.openskin.dev',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/openskin/, '')
      }
    }
  },
  build: {
    rollupOptions: {
      input: {
        home: resolve('index.html'),
        catalog: resolve('catalog.html'),
        portfolio: resolve('portfolio.html'),
        profile: resolve('profile.html'),
        item: resolve('item.html'),
        community: resolve('community.html')
      }
    }
  }
});