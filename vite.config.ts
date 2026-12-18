import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode, isSsrBuild }) => ({
  base: "/",
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    outDir: "dist",
    // public/ belongs in dist/ only; the SSR bundle is build-time tooling.
    copyPublicDir: !isSsrBuild,
    assetsDir: "assets",
    // Long-lived deps get their own chunks so a content change in app code
    // doesn't invalidate the cached vendor bundles.
    // The SSR build (src/entry-server.tsx, for the prerender) leaves
    // node_modules external, so vendor chunks only apply to the client build.
    rollupOptions: isSsrBuild ? {} : {
      output: {
        manualChunks: {
          "vendor-react": ["react", "react-dom", "react-router-dom"],
          "vendor-supabase": ["@supabase/supabase-js"],
          "vendor-query": ["@tanstack/react-query"],
        },
      },
    },
  },
}));
