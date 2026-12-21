import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

function resolveManualChunk(id: string): string | undefined {
  if (!id.includes('node_modules')) return undefined;
  if (id.includes('node_modules/chart.js')) return 'chart-vendor';
  if (
    id.includes('node_modules/@firebase/firestore') ||
    id.includes('node_modules/firebase/firestore')
  ) {
    return 'firebase-firestore';
  }
  if (id.includes('node_modules/@firebase/auth') || id.includes('node_modules/firebase/auth')) {
    return 'firebase-auth';
  }
  if (
    id.includes('node_modules/@tanstack/react-router') ||
    id.includes('node_modules/@tanstack/router-core')
  ) {
    return 'router-vendor';
  }
  if (
    id.includes('node_modules/react/') ||
    id.includes('node_modules/react-dom/') ||
    id.includes('node_modules/scheduler/')
  ) {
    return 'react-vendor';
  }
  return undefined;
}

export default defineConfig({
  plugins: [
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: true,
    }),
    react({
      babel: {
        plugins: ['babel-plugin-react-compiler'],
      },
    }),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'สมุดฝึกคำศัพท์ ป.1',
        short_name: 'คำศัพท์ ป.1',
        description: 'สมุดแบบฝึกหัดคำศัพท์ภาษาอังกฤษ ป.1 พร้อมระบบวัดผลและซิงค์ข้ามเครื่อง',
        lang: 'th',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#EFE8DA',
        theme_color: '#EFE8DA',
        icons: [
          {
            src: 'favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json}'],
        globIgnores: ['**/*.woff'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    assetsInlineLimit: 0,
    rollupOptions: {
      output: {
        manualChunks: resolveManualChunk,
      },
    },
  },
});
