// After tsup: write the notice for the third-party code bundled into dist, and
// refuse a build that would still load a package from the user's machine.
//
// Every runtime dependency is bundled (tsup.config.ts), so the licences those
// packages ask to travel with their code go in dist/THIRD_PARTY_LICENSES.txt,
// read from the packages the metafile says went in. A bare import or require
// left in dist means someone added a dependency the bundle did not take in;
// npx would then fetch it at start, outside the lock, so the build fails.
import { builtinModules } from "node:module";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dist = join(import.meta.dir, "..", "dist");
const metafile = join(dist, "metafile-esm.json");
const meta = JSON.parse(readFileSync(metafile, "utf8")) as { inputs: Record<string, unknown> };

// ws tries these native speed-ups inside a try and runs without them
const OPTIONAL = new Set(["bufferutil", "utf-8-validate"]);

// The package directory each bundled input lives in: the last node_modules/<name>
const packages = new Map<string, string>();
for (const input of Object.keys(meta.inputs)) {
  const at = input.lastIndexOf("node_modules/");
  if (at < 0) continue;
  const rest = input.slice(at + "node_modules/".length).split("/");
  const name = rest[0].startsWith("@") ? `${rest[0]}/${rest[1]}` : rest[0];
  // metafile paths are relative to the package, where tsup runs
  const dir = join(import.meta.dir, "..", input.slice(0, at), "node_modules", name);
  packages.set(name, dir);
}

const sections: string[] = [];
for (const [name, dir] of [...packages].sort(([a], [b]) => a.localeCompare(b))) {
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as { version: string; license?: string };
  const file = readdirSync(dir).find((f) => /^(licen[cs]e|copying)(\.|$)/i.test(f));
  if (!file) throw new Error(`${name}@${pkg.version} is bundled but has no licence file to ship with it`);
  sections.push(`${name}@${pkg.version} (${pkg.license ?? "see below"})\n\n${readFileSync(join(dir, file), "utf8").trim()}\n`);
}
writeFileSync(
  join(dist, "THIRD_PARTY_LICENSES.txt"),
  `figma-relai bundles the following packages. Their licences follow.\n\n${sections.join("\n---\n\n")}`
);

// Bare specifiers left in the bundle: import … from "x", import("x"), require("x").
// Template literals (${…}) and the code strings ajv writes for standalone use
// (require("ajv/…") inside quotes) are not loads.
const builtin = new Set(builtinModules.flatMap((m) => [m, `node:${m}`]));
const loads = /(?:^|[;\s])(?:import\s[^;'"]*?from\s*|import\s*\(\s*|__require\s*\(\s*|(?<![\w$.'"`])require\s*\(\s*)"([^"$]+)"/gm;
const stray: string[] = [];
for (const file of readdirSync(dist).filter((f) => f.endsWith(".js"))) {
  const code = readFileSync(join(dist, file), "utf8");
  for (const m of code.matchAll(loads)) {
    const spec = m[1];
    if (spec.startsWith(".") || builtin.has(spec) || builtin.has(spec.split("/")[0]) || OPTIONAL.has(spec)) continue;
    stray.push(`${file}: ${spec}`);
  }
}
if (stray.length) {
  console.error(`dist still loads packages from outside the bundle:\n  ${stray.join("\n  ")}`);
  process.exit(1);
}

// The metafile holds this machine's paths and is not part of the package
if (existsSync(metafile)) rmSync(metafile);
console.log(`bundled ${packages.size} third-party packages; notice written; no package loaded from outside the bundle`);
