import { copyFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Vercel serves this for any path that is not a real file, including /login.
function spaFallback() {
  return {
    name: 'spa-fallback',
    apply: 'build',
    writeBundle(options) {
      if (!options.dir) return
      copyFileSync(join(options.dir, 'index.html'), join(options.dir, '404.html'))
      // Public pages linked from Google Play must answer 200, not the 404 fallback.
      for (const page of ['privacy-policy', 'request-deletion']) {
        mkdirSync(join(options.dir, page), { recursive: true })
        copyFileSync(join(options.dir, 'index.html'), join(options.dir, page, 'index.html'))
      }
    },
  }
}

// Installable app. Only the app shell (JS/CSS/icons) is cached: Convex, Clerk and map tiles
// always go to the network, so live positions and sign-in are never served stale.
const pwa = VitePWA({
  registerType: 'prompt', // PwaStatus asks before swapping in a new build
  includeManifestIcons: false, // already matched by workbox.globPatterns
  useCredentials: true, // Vercel Deployment Protection needs cookies on the manifest request
  manifest: {
    id: '/',
    name: 'VanTrack Admin',
    short_name: 'VanTrack Admin',
    description: 'Fleet, students, trips and fees for VanTrack school vans.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    theme_color: '#ffffff',
    background_color: '#f8fafc',
    icons: [
      { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
      { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
    maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, // main bundle + maplibre worker are large
    navigateFallback: '/index.html',
    cleanupOutdatedCaches: true,
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), spaFallback(), pwa],
  resolve: {
    alias: {
      // Import backend functions with: import { api } from '@backend/_generated/api'
      '@backend': fileURLToPath(new URL('../backend/convex', import.meta.url)),
    },
  },
  server: {
    // Allow Vite to serve files from the sibling backend folder
    fs: { allow: ['..'] },
  },
})
