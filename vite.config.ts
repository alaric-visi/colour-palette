import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Relative base so the same build works at a domain root or a sub-path (e.g. GitHub Pages
  // at /colour-palette/). Override with BASE_PATH if you need an absolute base.
  base: process.env.BASE_PATH ?? "./",
  build: {
    target: "es2022",
    sourcemap: true,
  },
  plugins: [
    VitePWA({
      // Ask before swapping to a new version, so nobody loses work mid-edit.
      registerType: "prompt",
      injectRegister: false,
      includeAssets: ["favicon.svg", "icons/apple-touch-icon.png"],
      manifest: {
        name: "Colour Palette Generator",
        short_name: "Palettes",
        description: "Generate harmonious, accessible colour palettes from a base colour, and see them applied to real interfaces.",
        lang: "en-GB",
        start_url: "./",
        scope: "./",
        display: "standalone",
        background_color: "#e9e9e9",
        theme_color: "#e9e9e9",
        categories: ["design", "productivity", "utilities"],
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Precache everything the app needs, including the font files and the extraction worker,
        // so it works fully offline after the first visit.
        globPatterns: ["**/*.{js,css,html,woff2,png,svg,webmanifest}"],
        navigateFallback: "index.html",
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.ts"],
  },
});
