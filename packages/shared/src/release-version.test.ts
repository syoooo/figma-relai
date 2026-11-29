import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// A release writes its version in ten places, and the install commands in the
// README, the panel's setup guide and the site pin it. Missing one ships a panel or a
// site that names the previous release, so the other nine are read here and
// held to the root package.json.
const root = join(import.meta.dir, "..", "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");
const match = (path: string, pattern: RegExp) => read(path).match(pattern)?.[1] ?? `(no version found in ${path})`;

const version = JSON.parse(read("package.json")).version as string;

const places: Array<[string, string]> = [
  ...["shared", "mcp-server", "figma-plugin", "relay"].map(
    (pkg): [string, string] => [`packages/${pkg}/package.json`, JSON.parse(read(`packages/${pkg}/package.json`)).version]
  ),
  ["packages/mcp-server/src/version.ts", match("packages/mcp-server/src/version.ts", /export const VERSION = "([^"]+)"/)],
  ["packages/relay/src/index.ts", match("packages/relay/src/index.ts", /version: "([^"]+)"/)],
  ["packages/figma-plugin/ui.html", match("packages/figma-plugin/ui.html", /Relai v(\d[^\s<]*)/)],
  ["site/src/lib/translations.ts", match("site/src/lib/translations.ts", /export const VERSION = 'v([^']+)'/)],
  ["docs/manifest.json", JSON.parse(read("docs/manifest.json")).version],
];

describe("release version", () => {
  test("is a version number", () => {
    expect(version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  test("the other nine places name the root package.json's version", () => {
    expect(places).toHaveLength(9);
    expect(Object.fromEntries(places)).toEqual(Object.fromEntries(places.map(([path]) => [path, version])));
  });

  // The install commands people copy pin the release, so each one names this one
  const pinnedIn = (path: string) => [...read(path).matchAll(/figma-relai@([^\s"`'),]+)/g)].map((m) => m[1]);
  test.each([
    ["README.md", 5],
    ["packages/figma-plugin/ui.html", 3],
    ["site/src/components/landing/GetStarted.tsx", 3],
  ])("every version %s pins is this one", (path, atLeast) => {
    const pinned = pinnedIn(path).filter((v) => v !== "latest");
    expect(pinned.length).toBeGreaterThanOrEqual(atLeast);
    expect(pinned.filter((v) => v !== version)).toEqual([]);
  });
});
