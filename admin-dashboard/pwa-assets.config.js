import { defineConfig } from '@vite-pwa/assets-generator/config'

// Generates the installed-app icons from public/pwa-icon.svg (run: npm run generate-pwa-assets).
// The SVG is already full-bleed with the glyph inside the maskable safe zone, so no padding.
const background = '#475569' // slate-600

export default defineConfig({
  preset: {
    transparent: { sizes: [64, 192, 512], favicons: [], padding: 0 },
    maskable: { sizes: [512], padding: 0, resizeOptions: { background } },
    apple: { sizes: [180], padding: 0, resizeOptions: { background } },
  },
  images: ['public/pwa-icon.svg'],
})
