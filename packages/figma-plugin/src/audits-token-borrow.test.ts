import { beforeEach, describe, expect, test } from "bun:test";
import { dispatch } from "./dispatcher.js";
import "./handlers/audits-extra.js";

// A borrow is a component token that aliases another component's token. Which
// aliases count is the whole question: an alias from one collection into another
// that never aliases back is a layer (semantic → primitive), not a borrow.
type FakeVariable = {
  id: string;
  name: string;
  scopes: string[];
  resolvedType: string;
  valuesByMode: Record<string, unknown>;
  variableCollectionId: string;
  codeSyntax: { WEB?: string };
};

let seq = 0;
const raw = { r: 0, g: 0, b: 0, a: 1 };
const alias = (target: FakeVariable) => ({ type: "VARIABLE_ALIAS", id: target.id });
const variable = (collection: string, name: string, value: unknown = raw): FakeVariable => ({
  id: `VariableID:${collection}:${++seq}`,
  name,
  scopes: ["FRAME_FILL"],
  resolvedType: "COLOR",
  valuesByMode: { m: value },
  variableCollectionId: collection,
  codeSyntax: {},
});

let variables: FakeVariable[] = [];
let collections: Array<{ id: string; name: string }> = [];
let node: Record<string, unknown> = {};

function install() {
  (globalThis as unknown as { figma: unknown }).figma = {
    root: { getSharedPluginData: () => "" },
    currentPage: { id: "0:1", name: "Page 1", findAll: () => [], findAllWithCriteria: () => [] },
    variables: {
      getLocalVariablesAsync: async () => variables,
      getLocalVariableCollectionsAsync: async () => collections,
    },
    getLocalPaintStylesAsync: async () => [],
    getLocalTextStylesAsync: async () => [],
    getLocalEffectStylesAsync: async () => [],
    getLocalGridStylesAsync: async () => [],
    getNodeByIdAsync: async (id: string) => (id === "5:6" ? node : null),
  };
}

type Debt = {
  borrowedTokens: Array<{ token: string; aliases: string; collection: string }>;
  borrowCount: number;
  layerAliases: number;
  criterion: string;
};

beforeEach(() => {
  seq = 0;
});

describe("token borrowing across collections", () => {
  // Two layers: primitives, and a semantic collection whose component groups use
  // them. Shadow → _Shadow is a component's own primitive in another collection.
  function twoLayers() {
    collections = [
      { id: "prim", name: "Primitives" },
      { id: "sem", name: "Semantic" },
    ];
    const blue = variable("prim", "Blue/500");
    const shadow = variable("prim", "_Shadow/x/0");
    const iconSm = variable("sem", "Icon/Sizes/sm", alias(blue));
    variables = [
      blue,
      shadow,
      iconSm,
      variable("sem", "Shadow/x/sm", alias(shadow)),
      variable("sem", "Button/bg", alias(blue)),
      variable("sem", "Menu/icon", alias(iconSm)),
    ];
    node = {
      id: "5:6",
      name: "Menu",
      type: "FRAME",
      boundVariables: { fills: [{ id: variables[5].id }, { id: variables[3].id }] },
      findAll: () => [],
    };
    install();
  }

  test("an alias into a lower collection is a layer, not a borrow", async () => {
    twoLayers();
    const out = (await dispatch("audit_token_debt", {})) as Debt;
    expect(out.borrowedTokens.map((b) => `${b.token} → ${b.aliases}`)).toEqual(["Menu/icon → Icon/Sizes/sm"]);
    expect(out.borrowCount).toBe(1);
    expect(out.layerAliases).toBe(3);
    expect(out.criterion).toContain("collection");
  });

  test("the node rule draws the same line", async () => {
    twoLayers();
    const out = (await dispatch("audit_node_tokens", { nodeId: "5:6" })) as {
      borrowed: Array<{ token: string; aliases: string }>;
    };
    expect(out.borrowed).toEqual([{ token: "Menu/icon", aliases: "Icon/Sizes/sm" }]);
  });

  test("two collections that alias each other are not layers of one another", async () => {
    collections = [
      { id: "a", name: "A" },
      { id: "b", name: "B" },
    ];
    const cardBg = variable("a", "Card/bg");
    const toastBg = variable("b", "Toast/bg");
    variables = [cardBg, toastBg, variable("b", "Toast/fg", alias(cardBg)), variable("a", "Card/fg", alias(toastBg))];
    install();
    const out = (await dispatch("audit_token_debt", {})) as Debt;
    expect(out.borrowedTokens.map((b) => `${b.token} → ${b.aliases}`).sort()).toEqual([
      "Card/fg → Toast/bg",
      "Toast/fg → Card/bg",
    ]);
    expect(out.layerAliases).toBe(0);
  });

  test("a file with one collection is judged by group, as before", async () => {
    collections = [{ id: "c", name: "Tokens" }];
    const lender = variable("c", "Button/bg");
    variables = [lender, variable("c", "Card/bg", alias(lender)), variable("c", "Card/fg", alias(lender))];
    install();
    const out = (await dispatch("audit_token_debt", {})) as Debt;
    expect(out.borrowCount).toBe(2);
    expect(out.layerAliases).toBe(0);
  });
});
