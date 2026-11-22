import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import cascadeLayers from "@csstools/postcss-cascade-layers";
import path from "node:path";
import { Agent } from "node:http";
import { localDownloads } from "./build-tools/downloads.ts";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const localAuth = env.VITE_DEV_AUTH === "true";
  const localLan = localAuth && env.VITE_DEV_LAN === "true";
  const apiPort = Number(env.TABLE121_API_PORT || 8080);
  if (!Number.isInteger(apiPort) || apiPort < 1 || apiPort > 65535) {
    throw new Error("TABLE121_API_PORT must be between 1 and 65535.");
  }
  const localApi = {
    target: `http://127.0.0.1:${apiPort}`,
    changeOrigin: false,
    agent: new Agent({ keepAlive: true }),
    headers: { connection: "keep-alive" },
  };
  return {
    base: "./",
    plugins: [react(), tailwindcss(), localDownloads(process.cwd(), localLan)],
    resolve: { alias: { "@": path.resolve(import.meta.dirname, "./src") } },
    css: { postcss: { plugins: [cascadeLayers()] } },
    build: { target: "chrome91", cssTarget: "chrome91" },
    server: {
      host: localLan ? "0.0.0.0" : "127.0.0.1",
      port: 5173,
      strictPort: true,
      // Keep the API and Firestore emulator on loopback; phones reach only this web origin.
      proxy: localAuth ? { "/api": localApi, "/healthz": localApi } : undefined,
      // APK aliases are served by localDownloads. Keep backups, logs and signing data off Wi-Fi.
      fs: { allow: ["index.html", "src", "shared", "public", "node_modules"] },
      watch: { ignored: ["**/.cache/**", "**/android/**", "**/artifacts/**", "**/.npm-cache/**"] },
    },
    preview: { host: "127.0.0.1", port: 5173, strictPort: true },
  };
});
