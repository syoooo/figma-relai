import { beforeEach, describe, expect, test } from "bun:test";
import { dispatch } from "./dispatcher.js";
import "./handlers/variables.js";

// Figma still returns a deleted variable by id, with its name and values; only
// the file's local list leaves it out. Commands that act on a variable by id
// must not write to it or bind it.
type FakeVariable = { id: string; name: string; remote: boolean; scopes: string[]; setValueForMode: () => void };
const fake = (id: string, name: string, remote = false): FakeVariable => ({
  id,
  name,
  remote,
  scopes: [],
  setValueForMode: () => {},
});
const live = fake("VariableID:1:1", "color/bg");
const gone = fake("VariableID:1:2", "color/old");
const library = fake("VariableID:abc/9:9", "brand/primary", true);
let bound: string[] = [];

beforeEach(() => {
  bound = [];
  const node = {
    id: "5:6",
    setBoundVariable: (_field: string, v: FakeVariable) => void bound.push(v.id),
  };
  (globalThis as unknown as { figma: unknown }).figma = {
    // Read by the page guards when another test file has registered them
    root: { getSharedPluginData: () => "" },
    variables: {
      getVariableByIdAsync: async (id: string) => [live, gone, library].find((v) => v.id === id) ?? null,
      getLocalVariablesAsync: async () => [live],
      createVariableAlias: (v: FakeVariable) => ({ type: "VARIABLE_ALIAS", id: v.id }),
    },
    getNodeByIdAsync: async (id: string) => (id === "5:6" ? node : null),
  };
});

describe("a deleted variable named by id", () => {
  test("is not bound to a node", async () => {
    await expect(
      dispatch("bind_variable", { nodeId: "5:6", variableId: gone.id, property: "width" })
    ).rejects.toThrow('Variable "color/old" (VariableID:1:2) was deleted from this file.');
    expect(bound).toEqual([]);
  });

  test("is not written to, nor used as an alias target", async () => {
    await expect(dispatch("update_variable", { variableId: gone.id, name: "x" })).rejects.toThrow("was deleted");
    await expect(
      dispatch("create_variable_alias", { variableId: live.id, targetVariableId: gone.id, modeId: "m" })
    ).rejects.toThrow('Target variable "color/old" (VariableID:1:2) was deleted from this file.');
  });

  test("a live local variable and a library variable still bind", async () => {
    await dispatch("bind_variable", { nodeId: "5:6", variableId: live.id, property: "width" });
    await dispatch("bind_variable", { nodeId: "5:6", variableId: library.id, property: "height" });
    expect(bound).toEqual([live.id, library.id]);
  });
});
