import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { SendCommandFn } from "../../tool-registry.js";
import { standardResult } from "../../semantic/response.js";
import { errorResult, noSelectionError } from "../../semantic/errors.js";
import { normalizeNode, calculateTokenCoverage } from "../../semantic/normalize.js";
import type {
  VerifyChangesData,
  ValidateDesignRulesData,
  DesignRuleResult,
} from "@figma-relai/shared";

export function register(server: McpServer, sendCommand: SendCommandFn): void {
  // ─── verify_changes ─────────────────────────────────────────────
  server.tool(
    "verify_changes",
    "Verify that a node's current properties match expected values. Use after set_properties or batch_execute to confirm changes applied correctly. Returns match/mismatch for each checked field.",
    {
      nodeId: z.string().describe("Node ID to verify"),
      expected: z.record(z.string(), z.unknown()).describe("Expected property values, e.g. { fill: '#3B82F6', cornerRadius: 8 }"),
    },
    { readOnlyHint: true },
    async ({ nodeId, expected }) => {
      try {
        const nodeInfo = await sendCommand("get_node_info", { nodeId, depth: 2 }) as any;
        if (!nodeInfo) {
          return errorResult(
            "invalid_input",
            `Node '${nodeId}' not found — it may have been deleted`,
            { suggestion: "Use search_nodes to find the node", tool: "search_nodes" }
          );
        }

        const normalized = normalizeNode(nodeInfo);
        if (!normalized) {
          return errorResult(
            "invalid_input",
            `Could not normalize node '${nodeId}'`,
            { suggestion: "Try get_node_details for raw data", tool: "get_node_details", args: { nodeId } }
          );
        }

        const fields: VerifyChangesData["fields"] = [];
        for (const [key, expectedValue] of Object.entries(expected)) {
          const actual = getNestedValue(normalized, nodeInfo, key);
          const match = deepEqual(actual, expectedValue);
          fields.push({ field: key, expected: expectedValue, actual, match });
        }

        const allMatch = fields.every(f => f.match);

        const data: VerifyChangesData = {
          nodeId,
          allMatch,
          fields,
        };

        return standardResult({
          summary: allMatch
            ? `All ${fields.length} checked properties match expected values`
            : `${fields.filter(f => !f.match).length} of ${fields.length} properties don't match expected values`,
          data,
          recommended_next: allMatch
            ? [{ tool: "screenshot", reason: "Visually confirm the changes" }]
            : [{ tool: "set_properties", reason: "Re-apply changes that didn't match", args: { nodeIds: [nodeId] } }],
        });
      } catch (error) {
        return errorResult(
          "connection_error",
          `Verification failed: ${error instanceof Error ? error.message : String(error)}`,
          { suggestion: "Ensure Figma plugin is connected", tool: "join_room" }
        );
      }
    }
  );

  // ─── validate_design_rules ──────────────────────────────────────
  server.tool(
    "validate_design_rules",
    "Run design quality rules on a node: token coverage, token scopes, cross-component token borrowing, bound tokens without a WEB code syntax, dimension stability across states, fixed-size text that would clip, auto-layout usage, naming conventions, and accessibility basics. Use after modifications and before calling a component done — these rules catch the faults that look perfect on the canvas and surface weeks later in someone else's file. Returns pass/fail for each rule with fix suggestions.",
    {
      nodeId: z.string().optional().describe("Root node to validate (default: current selection)"),
      platform: z.enum(["desktop", "mobile"]).optional().describe("Target-size profile for the touch rule: desktop 24px (default), mobile 44px"),
    },
    { readOnlyHint: true },
    async ({ nodeId, platform }) => {
      try {
        let targetId: string;
        if (nodeId) {
          targetId = nodeId;
        } else {
          const selection = await sendCommand("get_selection") as any;
          if (!selection?.nodes?.length) return noSelectionError();
          targetId = selection.nodes[0].id;
        }

        const [nodeInfo, boundVars] = await Promise.all([
          sendCommand("get_node_info", { nodeId: targetId, depth: 2 }) as Promise<any>,
          sendCommand("get_bound_variables", { nodeId: targetId }).catch(() => null) as Promise<any>,
        ]);

        if (!nodeInfo) {
          return errorResult("invalid_input", `Node '${targetId}' not found`, { suggestion: "Use search_nodes", tool: "search_nodes" });
        }

        const bv = boundVars?.boundVariables || {};
        const results: DesignRuleResult[] = [];

        // Rule 1: Token coverage — deep plugin-side walk when available; the
        // legacy shallow calculation reported 100% on component sets whose
        // variants were unbound (their own root has no paints to inspect).
        // Nothing to cover is not full coverage: with no paints in scope the
        // rule is listed as not checked instead of passing 0 of 0.
        let coverage: number | null;
        let coverageDetail = "";
        let nothingToCheck = "no fills or strokes in scope";
        const notChecked: Array<{ rule: string; reason: string }> = [];
        try {
          const audit = await sendCommand("audit_colors", { nodeId: targetId }, 60000) as any;
          if (typeof audit?.totalProperties !== "number") throw new Error("no audit");
          coverage = audit.totalProperties > 0 ? audit.boundCount / audit.totalProperties : null;
          coverageDetail = ` (${audit.boundCount}/${audit.totalProperties} paint props across ${audit.scanned} nodes${audit.hiddenCount ? `, ${audit.hiddenCount} hidden unbound` : ""})`;
        } catch {
          coverage = calculateTokenCoverage(nodeInfo, bv);
          coverageDetail = " (shallow — old plugin build)";
          nothingToCheck = "nothing the shallow check can measure (old plugin build)";
        }
        if (coverage === null) {
          notChecked.push({ rule: "token_coverage", reason: nothingToCheck });
        } else results.push({
          rule: "token_coverage",
          passed: coverage >= 0.8,
          severity: coverage >= 0.5 ? "warning" : "error",
          message: `Token coverage: ${Math.round(coverage * 100)}%${coverageDetail} (target: 80%+)`,
          nodeId: targetId,
          fix: coverage < 0.8
            ? { tool: "manage_variables", reason: "Bind hardcoded values that match an existing variable", args: { action: "tokenize", nodeId: targetId } }
            : undefined,
        });

        // Rule 2: Auto-layout usage
        if (nodeInfo.type === "FRAME" || nodeInfo.type === "COMPONENT") {
          const hasAutoLayout = nodeInfo.layoutMode && nodeInfo.layoutMode !== "NONE";
          const hasChildren = nodeInfo.children?.length >= 2;
          results.push({
            rule: "auto_layout",
            passed: hasAutoLayout || !hasChildren,
            severity: "warning",
            message: hasAutoLayout
              ? `Auto-layout: ${nodeInfo.layoutMode}`
              : hasChildren
                ? `No auto-layout on frame with ${nodeInfo.children.length} children`
                : "No children requiring auto-layout",
            nodeId: targetId,
            fix: !hasAutoLayout && hasChildren
              ? { tool: "set_properties", reason: "Add auto-layout for responsive behavior", args: { nodeIds: [targetId] } }
              : undefined,
          });
        }

        // Rule 3: Naming convention (no default names)
        const hasDefaultName = /^(Frame|Rectangle|Ellipse|Group|Text|Vector|Line|Polygon|Star)\s*\d*$/.test(nodeInfo.name);
        results.push({
          rule: "naming_convention",
          passed: !hasDefaultName,
          severity: "info",
          message: hasDefaultName
            ? `'${nodeInfo.name}' uses a default Figma name — rename for clarity`
            : `Name '${nodeInfo.name}' looks intentional`,
          nodeId: targetId,
          fix: hasDefaultName
            ? { tool: "set_properties", reason: "Rename with a semantic name", args: { nodeIds: [targetId] } }
            : undefined,
        });

        // Rule 3.5: Voice drift — advisory only, never fails the run.
        // Approved deviations are how design evolves; the flags exist so the
        // designer can rule "intent" (→ precedent) or "drift" (→ fix).
        try {
          const drift = (await sendCommand("audit_voice_drift", { nodeId: targetId }, 60000)) as {
            flagCount?: number;
            flags?: Array<{ property: string; value: number; name: string }>;
          };
          const count = drift?.flagCount ?? 0;
          const sample = (drift?.flags ?? [])
            .slice(0, 3)
            .map((f) => `${f.name}: ${f.property}=${f.value}`)
            .join("; ");
          results.push({
            rule: "voice_drift",
            passed: true,
            severity: "info",
            message:
              count === 0
                ? "On voice: every sampled value sits in this file's signature."
                : `${count} value(s) off this file's voice (advisory — may be intent): ${sample}${count > 3 ? " …" : ""}. If intentional, record a precedent; if drift, align to the file's signature.`,
            nodeId: targetId,
          });
        } catch {
          // Older plugin build — skip silently
        }

        // Rule 4: Interactive target minimum size (WCAG 2.5.8: 24px desktop,
        // 44px mobile). Containers are not targets — a PAGE named "Button"
        // has no size and must not fail with a 0×0 reading.
        const isContainerNode =
          nodeInfo.type === "PAGE" || nodeInfo.type === "SECTION" || nodeInfo.type === "DOCUMENT";
        if (!isContainerNode && (nodeInfo.type === "INSTANCE" || nodeInfo.name?.toLowerCase().includes("button"))) {
          const minTarget = platform === "mobile" ? 44 : 24;
          const w = nodeInfo.width ?? 0;
          const h = nodeInfo.height ?? 0;
          const adequate = w >= minTarget && h >= minTarget;
          results.push({
            rule: "touch_target_size",
            passed: adequate,
            severity: "warning",
            message: adequate
              ? `Target size: ${Math.round(w)}×${Math.round(h)}px (OK, minimum ${minTarget}px)`
              : `Target size: ${Math.round(w)}×${Math.round(h)}px (minimum ${minTarget}×${minTarget}px — WCAG 2.5.8${minTarget >= 44 ? ", mobile" : ""})`,
            nodeId: targetId,
            fix: !adequate
              ? { tool: "set_properties", reason: "Increase size to meet the target-size minimum", args: { nodeIds: [targetId] } }
              : undefined,
          });
        }

        // Rule 5: Orphaned instances (main component deleted — the instance
        // survives on a detached internal copy and silently stops updating)
        try {
          const orph = await sendCommand("find_orphan_instances", { nodeId: targetId }, 60000) as any;
          if (orph && typeof orph.scanned === "number") {
            const found: any[] = orph.orphans ?? [];
            results.push({
              rule: "orphaned_instances",
              passed: found.length === 0,
              severity: "warning",
              message: found.length
                ? `${found.length} instance(s) reference deleted components (of ${orph.scanned} scanned): ${found.slice(0, 3).map((o: any) => o.name).join(", ")}${found.length > 3 ? "…" : ""}`
                : `No orphaned instances (${orph.scanned} scanned)`,
              nodeId: targetId,
              fix: found.length
                ? { tool: "manage_components", reason: "Re-instantiate from a living component, or detach deliberately", args: { action: "list" } }
                : undefined,
            });
          }
        } catch {
          // plugin build without the handler — rule silently absent
        }

        // Rule 5.5: component properties wired to nothing. A declared property
        // no variant references shows up in the panel and does nothing when
        // used; a variant that lost its slot to clone() looks identical to its
        // siblings. Neither is visible on the canvas.
        try {
          const wiring = (await sendCommand(
            "audit_component_properties",
            { nodeId: targetId },
            60000
          )) as { scanned?: number; findings?: string[] };
          if (wiring && typeof wiring.scanned === "number" && wiring.scanned > 0) {
            const findings = wiring.findings ?? [];
            results.push({
              rule: "property_wiring",
              passed: findings.length === 0,
              severity: "warning",
              message: findings.length
                ? `${findings.length} component-property fault(s) across ${wiring.scanned} set(s): ${findings.slice(0, 2).join(" | ")}${findings.length > 2 ? " …" : ""}`
                : `Every declared property is referenced by a layer (${wiring.scanned} set(s) checked)`,
              nodeId: targetId,
              fix: findings.length
                ? {
                    tool: "manage_components",
                    reason: "Wire the property to a layer, or delete it",
                    args: { action: "props" },
                  }
                : undefined,
            });
          }
        } catch {
          // plugin build without the handler — rule silently absent
        }

        // Rules 6-7: the two token faults that look perfect on the canvas.
        // A token left at ALL_SCOPES offers itself in every property picker in
        // the file; a token that aliases another component's token inherits that
        // component's changes. Both are cheap to fix now and expensive later.
        try {
          const tok = (await sendCommand("audit_node_tokens", { nodeId: targetId }, 60000)) as {
            tokensBound?: number;
            wideScopes?: Array<{ name: string; resolvedType: string }>;
            borrowed?: Array<{ token: string; aliases: string }>;
            noWebCodeSyntax?: string[];
            truncated?: boolean;
          };
          if (tok && typeof tok.tokensBound === "number") {
            const wide = tok.wideScopes ?? [];
            const borrowed = tok.borrowed ?? [];
            results.push({
              rule: "token_scopes",
              passed: wide.length === 0,
              severity: "warning",
              message: wide.length
                ? `${wide.length} of ${tok.tokensBound} bound token(s) are still ALL_SCOPES: ${wide.slice(0, 4).map((w) => w.name).join(", ")}${wide.length > 4 ? "…" : ""}. A wide-open token shows up in every property picker — a stroke weight offered as padding, a text colour offered as a border.`
                : `Scopes narrowed on all ${tok.tokensBound} bound token(s)`,
              nodeId: targetId,
              fix: wide.length
                ? { tool: "manage_variables", reason: "Narrow each token's scopes to the properties it is for", args: { action: "update" } }
                : undefined,
            });
            results.push({
              rule: "token_borrowing",
              passed: borrowed.length === 0,
              severity: "error",
              message: borrowed.length
                ? `${borrowed.length} token(s) alias another component's token: ${borrowed.slice(0, 3).map((b) => `${b.token} → ${b.aliases}`).join("; ")}${borrowed.length > 3 ? "…" : ""}. Point both at the shared upstream instead — as written, changing that component changes this one too.`
                : `No cross-component borrowing among ${tok.tokensBound} bound token(s)`,
              nodeId: targetId,
              fix: borrowed.length
                ? { tool: "manage_variables", reason: "Re-point the borrowing token at the same upstream the lender uses", args: { action: "update" } }
                : undefined,
            });
            // Older plugins do not report it; leave the rule out rather than pass it
            if (Array.isArray(tok.noWebCodeSyntax)) {
              const bare = tok.noWebCodeSyntax;
              results.push({
                rule: "token_code_syntax",
                passed: bare.length === 0,
                severity: "warning",
                message: bare.length
                  ? `${bare.length} of ${tok.tokensBound} bound token(s) have no WEB code syntax: ${bare.slice(0, 4).join(", ")}${bare.length > 4 ? "…" : ""}. Handoff and code tools will name them by their Figma name, which your code does not have.`
                  : `Every local bound token has a WEB code syntax (${tok.tokensBound} bound)`,
                nodeId: targetId,
                fix: bare.length
                  ? { tool: "manage_variables", reason: "Set each token's WEB code syntax to the name your code uses", args: { action: "set_code_syntax", platform: "WEB" } }
                  : undefined,
              });
            }
          }
        } catch {
          // plugin build without the handler — rules silently absent
        }

        // Rules 8-9: the two faults a written rule can state but never catch.
        // A state that moves the box makes the page twitch on every toggle; a
        // text box that cannot grow clips the longest value, which is the one
        // nobody previews.
        try {
          const dim = (await sendCommand("audit_dimension_stability", { nodeId: targetId }, 60000)) as {
            setsScanned?: number;
            jitter?: Array<{ set: string; axis: string; holding: string; spread: string; variants: string[] }>;
            jitterCount?: number;
            fixedText?: Array<{ node: string; text: string; box: string }>;
            fixedTextCount?: number;
          };
          if (dim && typeof dim.setsScanned === "number") {
            const jitter = dim.jitter ?? [];
            results.push({
              rule: "dimension_stability",
              passed: (dim.jitterCount ?? 0) === 0,
              severity: "error",
              message: jitter.length
                ? `${dim.jitterCount} state change(s) move the box: ${jitter.slice(0, 2).map((j) => `${j.set} [${j.holding}] ${j.axis} → ${j.spread}`).join("; ")}${(dim.jitterCount ?? 0) > 2 ? " …" : ""}. Reserve the padding and the line box in every state so only the appearance changes.`
                : `No state changes the box across ${dim.setsScanned} set(s)`,
              nodeId: targetId,
              fix: jitter.length
                ? { tool: "set_properties", reason: "Give every state the same padding and height; change only the appearance", args: { nodeId: targetId } }
                : undefined,
            });
            const fixed = dim.fixedText ?? [];
            results.push({
              rule: "text_can_grow",
              passed: true,
              severity: "info",
              message: fixed.length
                ? `${dim.fixedTextCount} fixed-size text node(s) — a fixed box clips instead of growing, so check the longest value: ${fixed.slice(0, 3).map((f) => `${f.node} "${f.text}" (${f.box})`).join("; ")}${(dim.fixedTextCount ?? 0) > 3 ? " …" : ""}`
                : "No fixed-size text inside auto-layout — every label can grow to its longest value",
              nodeId: targetId,
            });
          }
        } catch {
          // plugin build without the handler — rules silently absent
        }

        const passed = results.filter(r => r.passed).length;
        const failed = results.filter(r => !r.passed).length;

        const data: ValidateDesignRulesData = {
          rulesChecked: results.length,
          passed,
          failed,
          results,
          ...(notChecked.length ? { notChecked } : {}),
        };

        return standardResult({
          summary:
            `Design validation: ${passed}/${results.length} rules passed, ${failed} failed` +
            (notChecked.length ? `; not checked: ${notChecked.map((n) => `${n.rule} (${n.reason})`).join(", ")}` : ""),
          data,
          recommended_next: failed > 0
            ? results.filter(r => !r.passed && r.fix).map(r => r.fix!).slice(0, 3)
            : [{ tool: "screenshot", reason: "Visually confirm the design quality" }],
        });
      } catch (error) {
        return errorResult(
          "connection_error",
          `Validation failed: ${error instanceof Error ? error.message : String(error)}`,
          { suggestion: "Ensure Figma plugin is connected", tool: "join_room" }
        );
      }
    }
  );

  // ─── verify_visual ──────────────────────────────────────────────
  server.tool(
    "verify_visual",
    "The write→see→assert loop in one call: screenshots a node AND (optionally) checks expected property values. Returns the image plus structured pass/fail. Use after visual edits instead of separate screenshot + verify_changes calls.",
    {
      nodeId: z.string().describe("Node to verify"),
      expected: z
        .record(z.string(), z.unknown())
        .optional()
        .describe("Expected property values, e.g. { cornerRadius: 8, width: 320 }"),
    },
    { readOnlyHint: true },
    async ({ nodeId, expected }) => {
      try {
        const [shot, nodeInfo] = await Promise.all([
          sendCommand("get_screenshot", { nodeId }, 60000) as Promise<{
            imageData?: string;
            mimeType?: string;
          }>,
          expected
            ? (sendCommand("get_node_info", { nodeId, depth: 2 }) as Promise<unknown>)
            : Promise.resolve(null),
        ]);

        const content: Array<
          | { type: "image"; data: string; mimeType: string }
          | { type: "text"; text: string }
        > = [];
        if (shot?.imageData) {
          content.push({
            type: "image",
            data: shot.imageData,
            mimeType: shot.mimeType ?? "image/png",
          });
        }

        if (expected && nodeInfo) {
          const normalized = normalizeNode(nodeInfo) ?? {};
          const fields = Object.entries(expected).map(([key, expectedValue]) => {
            const actual = getNestedValue(normalized, nodeInfo, key);
            return { field: key, expected: expectedValue, actual, match: deepEqual(actual, expectedValue) };
          });
          const failing = fields.filter((f) => !f.match);
          content.push({
            type: "text",
            text: JSON.stringify(
              {
                summary:
                  failing.length === 0
                    ? `All ${fields.length} checked properties match — confirm the screenshot looks right`
                    : `${failing.length}/${fields.length} properties do NOT match`,
                fields,
              },
              null,
              2
            ),
          });
        } else if (!shot?.imageData) {
          content.push({ type: "text", text: "Screenshot unavailable for this node." });
        }

        return { content };
      } catch (error) {
        return errorResult(
          "connection_error",
          `Visual verification failed: ${error instanceof Error ? error.message : String(error)}`,
          { suggestion: "Ensure Figma plugin is connected", tool: "join_room" }
        );
      }
    }
  );
}

// ── Helpers ──────────────────────────────────────────────────────────

function getNestedValue(normalized: any, raw: any, key: string): unknown {
  // Check normalized summary first
  if (key in normalized) return normalized[key];
  // Check common nested paths
  if (key === "width") return normalized.size?.width;
  if (key === "height") return normalized.size?.height;
  if (key === "x") return normalized.position?.x;
  if (key === "y") return normalized.position?.y;
  // Fallback to raw node data
  return raw[key];
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a == null || b == null) return false;
  if (typeof a === "number" && typeof b === "number") {
    return Math.abs(a - b) < 0.01; // Float tolerance
  }
  if (typeof a === "string" && typeof b === "string") {
    return a.toLowerCase() === b.toLowerCase();
  }
  return JSON.stringify(a) === JSON.stringify(b);
}
