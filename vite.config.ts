import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  esbuild: {
    drop: ['debugger'],
  },
  build: {
    target: 'es2020',
    cssCodeSplit: true,
    sourcemap: false,
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom'],
          'three-vendor': [
            'three',
            'three/examples/jsm/loaders/GLTFLoader.js',
            'three/examples/jsm/utils/SkeletonUtils.js',
          ],
          'vision-vendor': ['@mediapipe/tasks-vision'],
          'pdf-vendor': ['pdfjs-dist'],
          'supabase-vendor': ['@supabase/supabase-js'],
          'programs-catalog': ['./src/data/programs.ts'],
        },
      },
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'push-sw.js'],
      manifest: {
        name: 'IRON CORE',
        short_name: 'IRON CORE',
        description: 'Персональное приложение для силовых программ, расчёта весов от 1ПМ и ПП-рецептов',
        start_url: './',
        display: 'standalone',
        background_color: '#0f1115',
        theme_color: '#0f1115',
        orientation: 'portrait',
        icons: [
          {
            src: './icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: './icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['**/onboarding/**'],
        cleanupOutdatedCaches: true,
        navigateFallbackDenylist: [/^\/api\//, /^\/assets\//, /\.[a-zA-Z0-9]{2,8}$/],
        clientsClaim: true,
        importScripts: ['push-sw.js'],
        runtimeCaching: [
          {
            urlPattern: /\/models\/.*\.(?:bin|glb)$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'ironcore-3d-models-cache',
              expiration: { maxEntries: 8, maxAgeSeconds: 60 * 60 * 24 * 180 },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: { maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/tests/**/*.test.ts'],
  },
});
