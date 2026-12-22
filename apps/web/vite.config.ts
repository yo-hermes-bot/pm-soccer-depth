import { cpSync, createReadStream, existsSync, statSync } from "node:fs";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import vue from "@vitejs/plugin-vue";
import { defineConfig, type Plugin } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));
// data/processed lives at the repository root and is committed there.
const processed = resolve(root, "../../data/processed");

const CONTENT_TYPES: Record<string, string> = {
  ".json": "application/json",
  ".parquet": "application/octet-stream",
};

/**
 * Serves data/processed at /data/processed in dev and copies it into dist on
 * build, so the app always reads the committed prep output.
 */
function processedData(): Plugin {
  return {
    name: "processed-data",
    configureServer(server) {
      server.middlewares.use("/data/processed", (req, res, next) => {
        const url = decodeURIComponent((req.url ?? "/").split("?")[0]);
        const file = resolve(processed, "." + url);
        if (
          !file.startsWith(processed) ||
          !existsSync(file) ||
          !statSync(file).isFile()
        ) {
          next();
          return;
        }
        res.setHeader(
          "Content-Type",
          CONTENT_TYPES[extname(file)] ?? "application/octet-stream",
        );
        createReadStream(file).pipe(res);
      });
    },
    closeBundle() {
      cpSync(processed, resolve(root, "dist/data/processed"), {
        recursive: true,
      });
    },
  };
}

export default defineConfig({
  plugins: [vue(), processedData()],
});
