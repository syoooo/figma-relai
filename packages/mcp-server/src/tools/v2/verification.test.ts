import { describe, expect, test } from "bun:test";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { SendCommandFn } from "../../tool-registry.js";
import { register } from "./verification.js";

// validate_design_rules driven through a fake server and a fake plugin that
// answers the colour audit with the counts it is given.
type Handler = (args: Record<string, unknown>) => Promise<{ content: Array<{ text: string }> }>;

function validate(colors: { boundCount: number; totalProperties: number } | null) {
  const handlers = new Map<string, Handler>();
  const server = {
    tool: (name: string, ...rest: unknown[]) => handlers.set(name, rest[rest.length - 1] as Handler),
  } as unknown as McpServer;
  const sendCommand: SendCommandFn = async (command) => {
    if (command === "get_node_info") return { id: "1:1", name: "Card", type: "GROUP" };
    if (command === "get_bound_variables") return { boundVariables: {} };
    if (command === "audit_colors" && colors) return { ...colors, scanned: 3 };
    throw new Error("not in this build");
  };
  register(server, sendCommand);
  return handlers.get("validate_design_rules")!({ nodeId: "1:1" }).then((r) => JSON.parse(r.content[0].text));
}

describe("token coverage", () => {
  test("a node with no fills or strokes has nothing to cover: the rule is not checked, not passed", async () => {
    const res = await validate({ boundCount: 0, totalProperties: 0 });
    expect(res.data.results.find((r: { rule: string }) => r.rule === "token_coverage")).toBeUndefined();
    expect(res.data.notChecked).toEqual([{ rule: "token_coverage", reason: "no fills or strokes in scope" }]);
    expect(res.summary).toContain("not checked: token_coverage");
  });

  test("a node with paints is measured as before", async () => {
    const res = await validate({ boundCount: 1, totalProperties: 4 });
    const rule = res.data.results.find((r: { rule: string }) => r.rule === "token_coverage");
    expect(rule.passed).toBe(false);
    expect(rule.message).toStartWith("Token coverage: 25%");
    expect(res.data.notChecked).toBeUndefined();
  });

  test("an old plugin build with nothing the shallow check can measure does not pass either", async () => {
    const res = await validate(null);
    expect(res.data.results.find((r: { rule: string }) => r.rule === "token_coverage")).toBeUndefined();
    expect(res.data.notChecked).toEqual([
      { rule: "token_coverage", reason: "nothing the shallow check can measure (old plugin build)" },
    ]);
  });
});
