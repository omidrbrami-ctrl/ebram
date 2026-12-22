import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'preload-hero-lcp',
        transformIndexHtml: {
          order: 'post',
          handler(html) {
            const stem = '/src/assets/images/hero_arsenal_flagship_1797537141864';
            const preloadTag = `<link data-hero-preload="1" rel="preload" as="image" href="${stem}-640.webp" imagesrcset="${stem}-480.webp 480w, ${stem}-640.webp 640w, ${stem}-960.webp 960w, ${stem}.webp 1376w" imagesizes="(max-width: 1023px) calc(100vw - 32px), 54vw" type="image/webp" fetchpriority="high" />`;
            return html.replace(
              '<link rel="preconnect" href="https://fonts.googleapis.com" />',
              `${preloadTag}\n    <link rel="preconnect" href="https://fonts.googleapis.com" />`,
            );
          },
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          // Inline the primary stylesheet into dist/index.html to eliminate the render-blocking CSS round trip
          const indexPath = path.join(distDir, 'index.html');
          if (fs.existsSync(indexPath)) {
            let html = fs.readFileSync(indexPath, 'utf8');
            html = html.replace(
              /<link rel="stylesheet"[^>]*href="(\/assets\/[^"]+\.css)"[^>]*>/,
              (full, href: string) => {
                const cssPath = path.join(distDir, href.replace(/^\//, ''));
                if (!fs.existsSync(cssPath)) return full;
                const css = fs.readFileSync(cssPath, 'utf8').replace(/<\/style/gi, '<\\/style');
                return `<style>${css}</style>`;
              },
            );
            fs.writeFileSync(indexPath, html, 'utf8');
          }
        },
      },
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: false,
        includeAssets: [
          'favicon.ico',
          'apple-touch-icon.png',
          'icon.svg',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'Arsenal — Modern Apparel & Footwear',
          short_name: 'Arsenal',
          description:
            'Flagship matchday jerseys, luxury leather runners, football boots, outerwear, and heavyweight streetwear.',
          theme_color: '#0A0B0D',
          background_color: '#0A0B0D',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//, /^\/src\//, /^\/assets\//],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/src\/assets\/images\/.*\.(?:webp|jpg|jpeg|png)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'arsenal-media-cache',
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react', 'motion', 'motion/react'],
    },
    build: {
      target: 'es2022',
      cssMinify: true,
      chunkSizeWarningLimit: 650,
      modulePreload: {
        resolveDependencies: (_filename, deps) =>
          deps.filter(
            (d) =>
              !d.includes('vendor-firebase') &&
              !d.includes('vendor-motion') &&
              !d.includes('vendor-recharts') &&
              !d.includes('AtelierFlatSketch'),
          ),
      },
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vite-preload',
                test: /preload-helper/,
                priority: 50,
              },
              {
                name: 'vendor-react',
                test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 40,
              },
              {
                name: 'vendor-motion',
                test: /[\\/]node_modules[\\/](motion|framer-motion|motion-dom|motion-utils)[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-firebase',
                test: /[\\/]node_modules[\\/](@?firebase)[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-recharts',
                test: /[\\/]node_modules[\\/](recharts|recharts-scale|d3-[^\\/]+|victory-vendor)[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-icons',
                test: /[\\/]node_modules[\\/]lucide-react[\\/]/,
                priority: 20,
              },
            ],
          },
        },
      },
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
