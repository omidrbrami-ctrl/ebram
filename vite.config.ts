import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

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
