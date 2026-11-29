import { beforeEach, describe, expect, test } from "bun:test";
import { dispatch } from "./dispatcher.js";
import "./handlers/audits-extra.js";

// Just enough of the figma global for the readiness score and the per-node
// token audit: local variables, an empty page, no styles or components.
type FakeVariable = {
  id: string;
  name: string;
  scopes: string[];
  resolvedType: string;
  valuesByMode: Record<string, unknown>;
  variableCollectionId: string;
  codeSyntax: { WEB?: string };
};

const variable = (id: string, name: string, web?: string): FakeVariable => ({
  id,
  name,
  scopes: ["FRAME_FILL"],
  resolvedType: "COLOR",
  valuesByMode: { m: { r: 0, g: 0, b: 0, a: 1 } },
  variableCollectionId: "c",
  codeSyntax: web ? { WEB: web } : {},
});

let variables: FakeVariable[] = [];

beforeEach(() => {
  variables = [
    variable("VariableID:1:1", "color/bg", "var(--color-bg)"),
    variable("VariableID:1:2", "color/fg"),
    variable("VariableID:1:3", "color/line"),
    variable("VariableID:1:4", "color/accent", "var(--color-accent)"),
  ];
  const card = {
    id: "5:6",
    name: "Card",
    type: "FRAME",
    boundVariables: { fills: [{ id: "VariableID:1:1" }], strokes: [{ id: "VariableID:1:2" }] },
    findAll: () => [],
  };
  (globalThis as unknown as { figma: unknown }).figma = {
    root: { getSharedPluginData: () => "" },
    currentPage: { id: "0:1", name: "Page 1", findAll: () => [], findAllWithCriteria: () => [] },
    variables: {
      getLocalVariablesAsync: async () => variables,
      getLocalVariableCollectionsAsync: async () => [{ id: "c", name: "Colors" }],
    },
    getLocalPaintStylesAsync: async () => [],
    getLocalTextStylesAsync: async () => [],
    getLocalEffectStylesAsync: async () => [],
    getLocalGridStylesAsync: async () => [],
    getNodeByIdAsync: async (id: string) => (id === "5:6" ? card : null),
  };
});

describe("WEB code syntax", () => {
  test("readiness scores the share of variables that have one and points to set_code_syntax", async () => {
    const out = (await dispatch("audit_readiness", {})) as {
      parts: Array<{ key: string; score: number; max: number }>;
      topGaps: Array<{ dimension: string; fix: string }>;
      inputs: { variablesWithWebCodeSyntax: number };
    };
    expect(out.parts.find((p) => p.key === "codeSyntax")).toEqual({ key: "codeSyntax", score: 5, max: 10 });
    expect(out.inputs.variablesWithWebCodeSyntax).toBe(2);
  });

  test("the node audit names the bound tokens that have none", async () => {
    const out = (await dispatch("audit_node_tokens", { nodeId: "5:6" })) as { noWebCodeSyntax: string[] };
    expect(out.noWebCodeSyntax).toEqual(["color/fg"]);
  });
});

describe("readiness score honesty", () => {
  test("a page with no filled layers leaves tokenized paint out instead of giving it full marks", async () => {
    const out = (await dispatch("audit_readiness", {})) as {
      scoringVersion: number;
      score: number;
      parts: Array<{ key: string; score: number; max: number }>;
      notScored: Array<{ dimension: string; reason: string }>;
    };
    expect(out.notScored).toEqual([{ dimension: "tokenizedPaint", reason: "no filled layers on this page" }]);
    expect(out.parts.map((p) => p.key)).not.toContain("tokenizedPaint");
    // conventions 0/20, precedents 0/15, semantic names 15/15, code syntax 5/10,
    // components 0/10, styles 0/10: 20 of the 80 points that were measured
    expect(out.score).toBe(25);
    expect(out.scoringVersion).toBe(3);
  });

  test("a page with fewer than 5 filled layers leaves tokenized paint out too", async () => {
    const filled = (id: string) => ({ id, type: "RECTANGLE", fills: [{ type: "SOLID" }], boundVariables: {} });
    // Another page: the voice fingerprint is cached per page for a while
    (figma as unknown as { currentPage: unknown }).currentPage = {
      id: "0:2",
      name: "Page 2",
      findAll: () => [filled("9:1"), filled("9:2")],
      findAllWithCriteria: () => [],
    };
    const out = (await dispatch("audit_readiness", {})) as { notScored: Array<{ dimension: string; reason: string }> };
    expect(out.notScored).toEqual([
      { dimension: "tokenizedPaint", reason: "only 2 filled layers on this page; a score needs at least 5" },
    ]);
  });
});
