import { build } from "esbuild";
import { mkdir } from "node:fs/promises";
await mkdir("server-dist", { recursive: true });
await build({
  entryPoints: {
    index: "server/index.ts",
    function: "server/function.ts",
    operator: "server/operator.ts",
  },
  outdir: "server-dist",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  packages: "external",
  sourcemap: true,
});
console.log("Server and maintenance function bundled in server-dist/");
