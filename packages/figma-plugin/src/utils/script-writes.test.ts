import { describe, expect, test } from "bun:test";
import { scriptMayWrite } from "./script-writes.js";

describe("scripts that may write", () => {
  // Each of these changes the file; the last group is what the old nudge regex missed
  const writes = [
    `figma.createRectangle();`,
    `const r = figma.createFrame(); r.resize(10, 10);`,
    `(await figma.getNodeByIdAsync("1:2")).remove();`,
    `const n = await figma.getNodeByIdAsync("1:2"); n.appendChild(figma.createText());`,
    `await relai.text(null, "Hi");`,
    `relai.set(node, { fills: [] });`,
    `const n = await figma.getNodeByIdAsync("1:2"); n.fills = [];`,
    `for (const n of figma.currentPage.children) n.name = "x";`,
    `node.x += 4;`,
    `node.opacity++;`,
    `const v = figma.variables.createVariable("a", c, "COLOR");`,
    `v.setValueForMode(m, { r: 0, g: 0, b: 0, a: 1 });`,
    `v.scopes = ["FRAME_FILL"];`,
    `text.setRangeFills(0, 2, []);`,
    `text.insertCharacters(0, "a");`,
    `figma.root.setSharedPluginData("relai", "guards", "");`,
    `await node.setFillStyleIdAsync(id);`,
    `Object.assign(node, { name: "x" });`,
    `node["fills"] = [];`,
    `(await get()).name = "x";`,
    `const out = {}; out.node = n; out.node.name = "x";`,
    `const list = []; list.push(n); list[0].visible = false;`,
    `const { remove } = node; remove.call(node);`,
    `const kill = node.remove.bind(node); kill();`,
    `eval("figma.createRectangle()");`,
    `figma["create" + "Rectangle"]();`,
    `const out = {}; nodes.forEach((out) => { out.name = "x"; });`,
    `let out = {}; out = node; out.name = "x";`,
    `node.remove?.();`,
    `node["remove"]?.();`,
    `await relai.text?.(null, "Hi");`,
    `[node.x, node.y] = [10, 20];`,
    `({ a: node.name } = { a: "x" });`,
    `let o = {}; [o] = figma.currentPage.selection; o.visible = false;`,
    `let o = {}; for (o of figma.currentPage.children) o.name = "x";`,
    `let o = {}; o &&= figma.currentPage; o.name = "x";`,
    `figma.triggerUndo();`,
    `node.lockAspectRatio();`,
    `figma.smartResize(node, 10, 10);`,
    `slide.reposition(0, 0);`,
    `node.clearExplicitVariableModeForCollection(c);`,
    `await figma.saveVersionHistoryAsync("v");`,
    `collection.extend("dark");`,
    `const ノード = figma.currentPage.selection[0]; ノード.name = "x";`,
  ];
  for (const code of writes) {
    test(code, () => expect(scriptMayWrite(code)).toBe(true));
  }
});

describe("scripts that only read", () => {
  const reads = [
    `return figma.currentPage.children.map((n) => ({ id: n.id, name: n.name }));`,
    `const n = await figma.getNodeByIdAsync("1:2"); return n.mainComponent.name;`,
    `const out = {}; for (const n of figma.currentPage.children) out[n.id] = n.type; return out;`,
    `const seen = new Set(); for (const n of nodes) seen.add(n.type); return [...seen];`,
    `const counts = new Map(); counts.set("a", 1); counts.delete("b"); return counts.size;`,
    `const rows = []; rows.push({ id: n.id }); return rows;`,
    `const total = { n: 0 }; total.n += 1; total.n++; return total;`,
    `return relai.query(figma.currentPage, "TEXT").length;`,
    `if (a.b === c.d || a.b !== 2 || a.b <= 3 || a.b >= 4) return 1;`,
    `await new Promise((r) => setTimeout(r, 100)); return 1;`,
    `const vars = await figma.variables.getLocalVariablesAsync(); return vars.filter((v) => v.scopes.length === 0).length;`,
    `const { id, name } = figma.currentPage.children[0]; return { id, name };`,
    `const seen = new Set(); seen.clear(); return \`\${seen.size}=\${"a"}\`;`,
    `const ボタン = figma.currentPage.findAll((n) => n.name === "ボタン"); return ボタン.length;`,
  ];
  for (const code of reads) {
    test(code, () => expect(scriptMayWrite(code)).toBe(false));
  }
});
