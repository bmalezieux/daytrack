import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
export default defineConfig({
  base: process.env.BASE_PATH || "/headache-medication-tracker/",
  plugins: [
    react(),
    {
      name: "offline-shell",
      closeBundle() {
        const files = (dir: string): string[] =>
          readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
            f.isDirectory() ? files(join(dir, f.name)) : [join(dir, f.name)],
          );
        const assets = files("dist").filter((f) => !f.endsWith("/sw.js"));
        const version = createHash("sha256")
          .update(readFileSync("public/sw.js"))
          .update(assets.map((f) => readFileSync(f)).join(""))
          .digest("hex")
          .slice(0, 16);
        const sw = readFileSync("public/sw.js", "utf8")
          .replace("__VERSION__", version)
          .replace(
            "/*__ASSETS__*/ []",
            JSON.stringify(["./", ...assets.map((f) => "./" + f.slice(5))]),
          );
        writeFileSync("dist/sw.js", sw);
      },
    },
  ],
  test: { include: ["src/**/*.test.ts"], environment: "node" },
});
