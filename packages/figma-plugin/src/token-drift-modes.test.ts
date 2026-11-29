import { beforeEach, describe, expect, test } from "bun:test";
import { dispatch } from "./dispatcher.js";
import "./handlers/design-system.js";

// tokenize compares a hardcoded paint with what each variable resolves to in
// the modes that apply to that node: the explicit modes on the node and its
// ancestors, and each collection's default mode for the rest. An alias
// resolves in the same set of modes. Two collections with two modes each:
//   Prim  A/B   p-color  red / blue
//   Sem   X/Y   s-direct green / magenta
//               s-alias  → p-color in both modes
type RGB = { r: number; g: number; b: number };
const red = { r: 1, g: 0, b: 0 };
const blue = { r: 0, g: 0, b: 1 };
const green = { r: 0, g: 1, b: 0 };
const magenta = { r: 1, g: 0, b: 1 };
const white = { r: 1, g: 1, b: 1 };

const PRIM = "VariableCollectionId:1:1";
const SEM = "VariableCollectionId:1:2";
const [A, B, X, Y] = ["1:0", "1:1", "2:0", "2:1"];

type FakeVariable = {
  id: string;
  name: string;
  resolvedType: "COLOR";
  scopes: string[];
  variableCollectionId: string;
  valuesByMode: Record<string, unknown>;
};
const variable = (id: string, name: string, collection: string, values: Record<string, unknown>): FakeVariable => ({
  id,
  name,
  resolvedType: "COLOR",
  scopes: ["ALL_SCOPES"],
  variableCollectionId: collection,
  valuesByMode: values,
});

type FakeNode = {
  id: string;
  name: string;
  type: string;
  parent: FakeNode | null;
  explicitVariableModes: Record<string, string>;
  fills?: unknown[];
  strokes?: unknown[];
  children?: FakeNode[];
  findAll?: () => FakeNode[];
};

let variables: Map<string, FakeVariable>;
let nodes: Map<string, FakeNode>;
let page: FakeNode;

const solid = (color: RGB) => ({ type: "SOLID", color, opacity: 1 });

function frame(id: string, name: string, modes: Record<string, string>, rectColor: RGB): FakeNode {
  const f: FakeNode = { id, name, type: "FRAME", parent: page, explicitVariableModes: modes, fills: [solid(white)], strokes: [] };
  const rect: FakeNode = {
    id: `${id}r`,
    name: `${name} rect`,
    type: "RECTANGLE",
    parent: f,
    explicitVariableModes: {},
    fills: [solid(rectColor)],
    strokes: [],
  };
  f.children = [rect];
  f.findAll = () => [rect];
  nodes.set(f.id, f);
  nodes.set(rect.id, rect);
  return f;
}

beforeEach(() => {
  const p = variable("VariableID:1:3", "q3/p-color", PRIM, { [A]: red, [B]: blue });
  variables = new Map(
    [
      p,
      variable("VariableID:1:4", "q3/s-direct", SEM, { [X]: green, [Y]: magenta }),
      variable("VariableID:1:5", "q3/s-alias", SEM, {
        [X]: { type: "VARIABLE_ALIAS", id: p.id },
        [Y]: { type: "VARIABLE_ALIAS", id: p.id },
      }),
    ].map((v) => [v.id, v])
  );
  const collections = [
    { id: PRIM, name: "Q3 Prim", defaultModeId: A, modes: [{ modeId: A, name: "A" }, { modeId: B, name: "B" }], variableIds: ["VariableID:1:3"] },
    { id: SEM, name: "Q3 Sem", defaultModeId: X, modes: [{ modeId: X, name: "X" }, { modeId: Y, name: "Y" }], variableIds: ["VariableID:1:4", "VariableID:1:5"] },
  ];
  nodes = new Map();
  page = { id: "0:1", name: "Page 1", type: "PAGE", parent: null, explicitVariableModes: {} };
  const frames = [
    frame("1:7", "F1 default", {}, blue),
    frame("1:9", "F2 prim-B", { [PRIM]: B }, blue),
    frame("1:11", "F3 prim-B-red", { [PRIM]: B }, red),
    frame("1:13", "F4 sem-Y", { [SEM]: Y }, magenta),
  ];
  page.children = frames;
  page.findAll = () => frames.flatMap((f) => [f, ...(f.children ?? [])]);
  (globalThis as unknown as { figma: unknown }).figma = {
    // Read by the page guards when another test file has registered them
    root: { getSharedPluginData: () => "" },
    currentPage: page,
    ui: { postMessage: () => {} },
    getNodeByIdAsync: async (id: string) => nodes.get(id) ?? null,
    variables: {
      getLocalVariableCollectionsAsync: async () => collections,
      getVariableCollectionByIdAsync: async (id: string) => collections.find((c) => c.id === id) ?? null,
      getVariableByIdAsync: async (id: string) => variables.get(id) ?? null,
      setBoundVariableForPaint: (paint: object, field: string, v: FakeVariable) => ({
        ...paint,
        boundVariables: { [field]: { type: "VARIABLE_ALIAS", id: v.id } },
      }),
    },
  };
});

type Finding = { nodeId: string; variableName: string; fixed?: boolean };
const tokenize = async (nodeId: string, fix = false) =>
  (await dispatch("scan_token_drift", { nodeId, fix })) as { findings: Finding[] };
const matchedOn = async (frameId: string) =>
  (await tokenize(frameId)).findings.filter((f) => f.nodeId === `${frameId}r`).map((f) => f.variableName);

describe("tokenize in a file with several modes", () => {
  test("F1, in the default modes: blue matches nothing (p-color is red in A)", async () => {
    expect(await matchedOn("1:7")).toEqual([]);
  });

  test("F2, Prim set to B: blue is p-color", async () => {
    expect(await matchedOn("1:9")).toEqual(["q3/p-color"]);
  });

  test("F3, Prim set to B: red matches nothing (p-color is blue in B)", async () => {
    expect(await matchedOn("1:11")).toEqual([]);
  });

  test("F4, Sem set to Y: magenta is s-direct", async () => {
    expect(await matchedOn("1:13")).toEqual(["q3/s-direct"]);
  });

  test("an alias resolves in the node's mode of the collection it points into", async () => {
    // Only s-alias may fill a shape, so the F2 match has to come through the alias
    variables.get("VariableID:1:3")!.scopes = ["FRAME_FILL"];
    expect(await matchedOn("1:9")).toEqual(["q3/s-alias"]);
    expect(await matchedOn("1:11")).toEqual([]);
  });

  test("fix:true leaves F3's red as it is, and binds F2's blue", async () => {
    await tokenize("1:11", true);
    expect(nodes.get("1:11r")!.fills).toEqual([solid(red)]);
    const f2 = await tokenize("1:9", true);
    expect(f2.findings.find((f) => f.nodeId === "1:9r")).toMatchObject({ variableName: "q3/p-color", fixed: true });
    expect((nodes.get("1:9r")!.fills![0] as { boundVariables?: unknown }).boundVariables).toEqual({
      color: { type: "VARIABLE_ALIAS", id: "VariableID:1:3" },
    });
  });

  test("a mode set on the page applies to the frames under it", async () => {
    page.explicitVariableModes = { [PRIM]: B };
    expect(await matchedOn("1:7")).toEqual(["q3/p-color"]);
  });
});
