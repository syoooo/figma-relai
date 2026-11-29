import { defineConfig } from "tsup";

// Every runtime dependency is bundled in, so `npx figma-relai` resolves no
// third-party package on the user's machine: what runs is what this build
// locked. The metafile lists what went in, for the licence notice and the
// bundle check (scripts/third-party-licenses.ts, scripts/check-bundle.ts).
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  target: "node18",
  sourcemap: true,
  clean: true,
  bundle: true,
  minify: false,
  metafile: true,
  noExternal: [/.*/],
  loader: {
    ".md": "text",
  },
  banner: {
    // Bundled CommonJS (ws, ajv) calls require(); an ES module has none
    js: [
      "#!/usr/bin/env node",
      "import { createRequire as __relaiCreateRequire } from 'node:module';",
      "const require = __relaiCreateRequire(import.meta.url);",
    ].join("\n"),
  },
});
