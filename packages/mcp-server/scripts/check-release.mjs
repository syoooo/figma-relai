// Run by prepublishOnly: refuse to publish unless the README copied in for the
// package is there and every version its install commands pin is this one. A
// pinned README that names the last release would install that release for
// everyone who follows it.
import { existsSync, readFileSync } from "node:fs";

if (!existsSync("README.md")) {
  console.error("\n[figma-relai] Use: npm run release -- --otp=...  (bare npm publish misses the README metadata)\n");
  process.exit(1);
}
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const pinned = [...readFileSync("README.md", "utf8").matchAll(/figma-relai@([^\s"`'),]+)/g)].map((m) => m[1]);
const wrong = pinned.filter((v) => v !== version && v !== "latest");
if (pinned.length === 0 || wrong.length > 0) {
  console.error(`\n[figma-relai] README.md pins ${pinned.length ? wrong.join(", ") : "no version"}; package.json is ${version}. Pin ${version} in the README's install commands.\n`);
  process.exit(1);
}
