import { defineConfig, loadEnv } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const proxyTarget = env.VITE_PROXY_TARGET || "http://localhost:8080";

  return {
    base: "./",
    plugins: [vue()],
    server: {
      host: "127.0.0.1",
      port: 5173,
      proxy: {
        "/v3": {
          target: proxyTarget,
          changeOrigin: true
        },
        "/api": {
          target: proxyTarget,
          changeOrigin: true
        }
      }
    },
    build: {
      outDir: "dist",
      assetsDir: "webjars/assets",
      emptyOutDir: true,
      sourcemap: false,
      chunkSizeWarningLimit: 1600
    }
  };
});
