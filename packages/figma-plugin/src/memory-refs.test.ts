import { beforeEach, describe, expect, test } from "bun:test";
import { dispatch } from "./dispatcher.js";
import { classifyError } from "./call-outcome.js";
import {
  attachPrecedents,
  precedentsChangedSinceRecorded,
  preflightPrecedents,
  readMemory,
  recordGatePrecedent,
} from "./handlers/memory.js";
import type { PrecedentEntry } from "./memory-core.js";

// Just enough of the figma global to record a precedent: root shared plugin
// data, variable and node lookups, pages and the panel channel.
const shared = new Map<string, string>();
const variables = new Map([["VariableID:1:23", { id: "VariableID:1:23", name: "Badge/border" }]]);
// Deleted: still found by id, gone from the file's local list
const deleted = new Map([["VariableID:4:4", { id: "VariableID:4:4", name: "Old/border" }]]);
const nodes = new Map([["5:6", { id: "5:6", name: "Card" }]]);

beforeEach(() => {
  shared.clear();
  (globalThis as unknown as { figma: unknown }).figma = {
    root: {
      children: [{ id: "0:1", name: "Page 1" }],
      getSharedPluginData: (ns: string, key: string) => shared.get(`${ns}:${key}`) ?? "",
      setSharedPluginData: (ns: string, key: string, value: string) => void shared.set(`${ns}:${key}`, value),
    },
    currentPage: { id: "0:2" },
    variables: {
      getVariableByIdAsync: async (id: string) => {
        if (!id.startsWith("VariableID:")) throw new Error(`Invalid variable id: ${id}`);
        return variables.get(id) ?? deleted.get(id) ?? null;
      },
      getLocalVariablesAsync: async () => [...variables.values()],
    },
    getNodeByIdAsync: async (id: string) => nodes.get(id) ?? null,
    ui: { postMessage: () => {} },
  };
});

const record = (refs: unknown) => dispatch("record_precedent", { text: "Badge border=1 is intent", refs });

describe("precedent token refs", () => {
  test("a bare N:M gets the VariableID: prefix; node and page refs are left as given", async () => {
    await record({ tokens: ["1:23"], nodes: ["5:6", "404:1"], pages: ["0:1"] });
    expect(readMemory()[0].refs).toEqual({
      tokens: [{ id: "VariableID:1:23", name: "Badge/border" }],
      nodes: [
        { id: "5:6", name: "Card", fp: expect.stringMatching(/^[0-9a-f]{8}$/) },
        { id: "404:1", name: undefined },
      ],
      pages: [{ id: "0:1", name: "Page 1" }],
    });
  });

  test("a precedent recorded with a bare N:M surfaces on a write to that variable", async () => {
    await record({ tokens: ["1:23"] });
    const out = attachPrecedents("update_variable", { variableId: "VariableID:1:23" }, { ok: true }) as {
      precedents?: unknown[];
    };
    expect(out.precedents).toHaveLength(1);
  });

  test("a token ref that names no variable is refused and nothing is saved", async () => {
    await expect(record({ tokens: ["VariableID:1:23", "9:9", "VariableID:8:8"] })).rejects.toThrow(
      'No variable found for token ref "9:9" (as VariableID:9:9), "VariableID:8:8" — nothing was saved.'
    );
    expect(readMemory()).toEqual([]);
  });

  test("a token ref to a deleted variable is refused like a missing one", async () => {
    await expect(record({ tokens: ["VariableID:4:4"] })).rejects.toThrow(
      'No variable found for token ref "VariableID:4:4" (deleted from this file) — nothing was saved.'
    );
    expect(readMemory()).toEqual([]);
  });

  test("a refused precedent says nothing changed (not_applied), so it can be fixed and sent again", async () => {
    const outcomeOf = async (p: Promise<unknown>) => {
      try {
        await p;
      } catch (error) {
        return classifyError(error, { phase: "handler", write: true });
      }
      throw new Error("expected a refusal");
    };
    for (const refused of [
      record({ tokens: ["9:9"] }),
      dispatch("record_precedent", { text: " " }),
      dispatch("record_precedent", { text: "x", kind: "rule" }),
      dispatch("remove_precedent", { id: "nope" }),
      dispatch("update_precedent", { id: "nope", text: "x" }),
    ]) {
      expect(await outcomeOf(refused)).toMatchObject({ code: "invalid_params", outcome: "not_applied", retry: "fix_input" });
    }
    expect(readMemory()).toEqual([]);
  });

  test("update takes the same path: prefixed when bare, refused when missing", async () => {
    const { id } = (await record({ nodes: ["5:6"] })) as { id: string };
    await dispatch("update_precedent", { id, refs: { tokens: ["1:23"] } });
    expect(readMemory()[0].refs).toEqual({ tokens: [{ id: "VariableID:1:23", name: "Badge/border" }] });

    const before: PrecedentEntry[] = readMemory();
    await expect(dispatch("update_precedent", { id, refs: { tokens: ["7:7"] } })).rejects.toThrow(
      'No variable found for token ref "7:7" (as VariableID:7:7)'
    );
    expect(readMemory()).toEqual(before);
  });
});

describe("gate precedents and token refs", () => {
  test("a variable that can't be found keeps the designer's reason, without the token ref", async () => {
    await recordGatePrecedent("delete_variable", { variableId: "VariableID:9:9" }, false, "never delete brand tokens");
    const entries = readMemory();
    expect(entries).toHaveLength(1);
    expect(entries[0].text).toBe("rejected delete_variable: never delete brand tokens");
    expect(entries[0].refs?.tokens).toBeUndefined();
    expect(entries[0].refs).toEqual({ pages: [{ id: "0:2", name: undefined }] });
  });

  test("a bare N:M from the approved command is saved with the VariableID: prefix", async () => {
    await recordGatePrecedent("update_variable", { variableId: "1:23" }, true, "border stays 1");
    const entries = readMemory();
    expect(entries).toHaveLength(1);
    expect(entries[0].refs).toEqual({ tokens: [{ id: "VariableID:1:23", name: "Badge/border" }] });
  });
});

describe("precedents matched before the write", () => {
  test("a write's result lists the precedents first, marked before_write", async () => {
    await record({ nodes: ["5:6"] });
    const out = attachPrecedents("set_properties", { nodeId: "5:6" }, { id: "5:6", updated: true }) as Record<
      string,
      unknown
    >;
    expect(Object.keys(out)).toEqual(["precedents", "precedentsMatched", "id", "updated"]);
    expect(out.precedentsMatched).toBe("before_write");
  });

  test("the match taken before dispatch is the one attached, whatever the write changed", async () => {
    const { id } = (await record({ nodes: ["5:6"] })) as { id: string };
    const pre = preflightPrecedents("delete_node", { nodeId: "5:6" });
    await dispatch("remove_precedent", { id });
    const out = attachPrecedents("delete_node", { nodeId: "5:6" }, { deleted: "5:6" }, pre) as {
      precedents?: Array<{ text: string }>;
    };
    expect(out.precedents?.[0].text).toBe("Badge border=1 is intent");
  });

  test("each command in a batch carries its own precedents", async () => {
    await record({ nodes: ["5:6"] });
    const params = {
      commands: [
        { command: "set_properties", params: { nodeId: "1:1" } },
        { command: "set_properties", params: { nodeId: "5:6" } },
      ],
    };
    const pre = preflightPrecedents("batch_execute", params);
    const out = attachPrecedents(
      "batch_execute",
      params,
      [
        { command: "set_properties", success: true, result: {} },
        { command: "set_properties", success: true, result: {} },
      ],
      pre
    ) as Array<Record<string, unknown>>;
    expect(out[0]).not.toHaveProperty("precedents");
    expect(out[1].precedents).toHaveLength(1);
  });

  test("reads and memory commands surface nothing", async () => {
    await record({ nodes: ["5:6"] });
    expect(preflightPrecedents("get_node_info", { nodeId: "5:6" })).toBeNull();
    expect(preflightPrecedents("update_precedent", { nodeId: "5:6" })).toBeNull();
  });

  test("precedents a script wrote straight into file memory surface on the next write", async () => {
    await record({ nodes: ["5:6"] });
    expect(preflightPrecedents("set_properties", { nodeId: "7:7" })).toBeNull();
    const raw: PrecedentEntry = {
      id: "raw1",
      date: "2026-10-28",
      kind: "intent",
      text: "written by a script",
      refs: { nodes: [{ id: "7:7" }] },
      source: "chat",
    };
    shared.set("relai:memory", JSON.stringify([raw, ...readMemory()]));
    expect(preflightPrecedents("set_properties", { nodeId: "7:7" })?.surfaced?.precedents[0].text).toBe(
      "written by a script"
    );
  });
});

describe("a precedent's node changed since it was recorded", () => {
  const hero = { id: "8:8", name: "Hero", type: "FRAME", width: 320, height: 200, x: 0, cornerRadius: 24, children: [] };
  nodes.set("8:8", hero as never);

  test("is flagged on the next write to that node; a move alone is not a change", async () => {
    hero.width = 320;
    hero.x = 0;
    const { id } = (await record({ nodes: ["8:8"] })) as { id: string };

    hero.x = 40;
    expect(await precedentsChangedSinceRecorded("set_properties", { nodeId: "8:8" })).toEqual(new Set());

    hero.width = 360;
    const changed = await precedentsChangedSinceRecorded("set_properties", { nodeId: "8:8" });
    expect(changed).toEqual(new Set([id]));
    const pre = preflightPrecedents("set_properties", { nodeId: "8:8" }, changed);
    expect(pre?.surfaced?.precedents[0]).toEqual({
      text: "Badge border=1 is intent",
      kind: "intent",
      date: expect.any(String),
      nodeChangedSinceRecorded: true,
    });
  });

  test("a node named inside a batch is checked too", async () => {
    hero.width = 320;
    const { id } = (await record({ nodes: ["8:8"] })) as { id: string };
    hero.width = 400;
    const params = { commands: [{ command: "set_properties", params: { nodeId: "8:8" } }] };
    expect(await precedentsChangedSinceRecorded("batch_execute", params)).toEqual(new Set([id]));
  });

  test("an approval reason carries no fingerprint, since it is saved before the approved write", async () => {
    await recordGatePrecedent("set_properties", { nodeId: "8:8" }, true, "hero grows on purpose");
    expect(readMemory()[0].refs?.nodes).toEqual([{ id: "8:8", name: "Hero" }]);
  });
});

// Commands run concurrently, and resolving refs awaits Figma. Each write must
// start from the memory as it is after that wait, or a write that landed in
// between is lost.
describe("precedent writes that overlap", () => {
  test("two updates with refs sent at once both stay", async () => {
    await record({});
    await record({});
    const [a, b] = readMemory().map((e) => e.id);
    await Promise.all([
      dispatch("update_precedent", { id: a, text: "first, now on the card", refs: { nodes: ["5:6"] } }),
      dispatch("update_precedent", { id: b, text: "second, now on the badge", refs: { tokens: ["VariableID:1:23"] } }),
    ]);
    const byId = new Map(readMemory().map((e) => [e.id, e]));
    expect(byId.get(a)?.text).toBe("first, now on the card");
    expect(byId.get(b)?.text).toBe("second, now on the badge");
    expect(byId.get(a)?.refs?.nodes?.[0]?.id).toBe("5:6");
    expect(byId.get(b)?.refs?.tokens?.[0]?.id).toBe("VariableID:1:23");
  });

  test("two precedents with refs recorded at once are both kept", async () => {
    await Promise.all([record({ nodes: ["5:6"] }), record({ tokens: ["VariableID:1:23"] })]);
    expect(readMemory()).toHaveLength(2);
  });

  test("an update of the refs and an update of the text to one precedent sent at once both stay", async () => {
    await record({});
    const [id] = readMemory().map((e) => e.id);
    await Promise.all([
      dispatch("update_precedent", { id, refs: { nodes: ["5:6"] } }),
      dispatch("update_precedent", { id, text: "now on the card" }),
    ]);
    const [entry] = readMemory();
    expect(entry.text).toBe("now on the card");
    expect(entry.refs?.nodes?.[0]?.id).toBe("5:6");
  });

  test("an update whose precedent was removed while its refs resolved changes nothing", async () => {
    await record({});
    const [id] = readMemory().map((e) => e.id);
    const update = dispatch("update_precedent", { id, text: "too late", refs: { nodes: ["5:6"] } });
    await dispatch("remove_precedent", { id });
    await expect(update).rejects.toThrow(`No precedent with id "${id}" — nothing was changed.`);
    expect(readMemory()).toEqual([]);
  });
});
