import { describe, expect, test } from "bun:test";
import { RelayCore, isAllowedOrigin, type RelaySocket } from "./relay-core.js";

class FakeSocket implements RelaySocket {
  sent: unknown[] = [];
  closed = false;
  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }
  close(): void {
    this.closed = true;
  }
  // Messages of a given type, most recent last
  ofType(type: string): Array<Record<string, unknown>> {
    return (this.sent as Array<Record<string, unknown>>).filter((m) => m.type === type);
  }
}

function connect(core: RelayCore<FakeSocket>): FakeSocket {
  const ws = new FakeSocket();
  core.handleOpen(ws);
  return ws;
}

function join(core: RelayCore<FakeSocket>, ws: FakeSocket, room: string, role?: string, meta?: Record<string, unknown>) {
  core.handleMessage(ws, JSON.stringify({ type: "join", id: `join-${room}-${role}`, room, role, ...(meta ? { meta } : {}) }));
}

describe("RelayCore", () => {
  test("hello probe identifies the relay", () => {
    const core = new RelayCore<FakeSocket>({ version: "9.9.9" });
    const ws = connect(core);
    core.handleMessage(ws, JSON.stringify({ type: "hello" }));
    expect(ws.ofType("hello")).toEqual([
      { type: "hello", server: "figma-relai", version: "9.9.9" },
    ]);
  });

  test("hello carries host capabilities, read fresh on every probe", () => {
    let hasToken = false;
    const core = new RelayCore<FakeSocket>({
      version: "9.9.9",
      features: () => ({ token: hasToken }),
    });
    const ws = connect(core);
    core.handleMessage(ws, JSON.stringify({ type: "hello" }));
    expect(ws.ofType("hello")[0]).toEqual({
      type: "hello",
      server: "figma-relai",
      version: "9.9.9",
      features: { token: false },
    });
    // A later `figma-relai login` must show up without restarting the relay
    hasToken = true;
    core.handleMessage(ws, JSON.stringify({ type: "hello" }));
    expect(ws.ofType("hello")[1]).toMatchObject({ features: { token: true } });
  });

  test("a throwing capability probe still yields a usable hello", () => {
    const core = new RelayCore<FakeSocket>({
      version: "9.9.9",
      features: () => {
        throw new Error("credentials unreadable");
      },
    });
    const ws = connect(core);
    core.handleMessage(ws, JSON.stringify({ type: "hello" }));
    expect(ws.ofType("hello")).toEqual([
      { type: "hello", server: "figma-relai", version: "9.9.9" },
    ]);
  });

  test("join responds with the request id so the MCP promise resolves", () => {
    const core = new RelayCore<FakeSocket>();
    const ws = connect(core);
    core.handleMessage(ws, JSON.stringify({ type: "join", id: "req-1", room: "r1" }));
    const withId = ws
      .ofType("system")
      .find((m) => (m.message as { id?: string })?.id === "req-1");
    expect(withId).toBeDefined();
    expect((withId!.message as { result: string }).result).toContain("r1");
  });

  test("presence is broadcast to all members including the newcomer", () => {
    const core = new RelayCore<FakeSocket>();
    const plugin = connect(core);
    join(core, plugin, "r1", "plugin");
    expect(plugin.ofType("presence").at(-1)?.peers).toEqual([{ role: "plugin", meta: undefined }]);

    const agent = connect(core);
    join(core, agent, "r1", "agent");
    const latest = plugin.ofType("presence").at(-1)?.peers as Array<{ role: string; meta?: unknown }>;
    expect(latest.map((p) => p.role).sort()).toEqual(["agent", "plugin"]);
    expect(agent.ofType("presence").length).toBe(1);
  });

  test("presence updates when a peer disconnects", () => {
    const core = new RelayCore<FakeSocket>();
    const plugin = connect(core);
    const agent = connect(core);
    join(core, plugin, "r1", "plugin");
    join(core, agent, "r1", "agent");
    core.handleClose(plugin);
    const latest = agent.ofType("presence").at(-1)?.peers as Array<{ role: string; meta?: unknown }>;
    expect(latest).toEqual([{ role: "agent", meta: undefined }]);
  });

  test("list_rooms reports plugin presence and agent counts, skipping empty rooms", () => {
    const core = new RelayCore<FakeSocket>();
    const plugin = connect(core);
    const agent = connect(core);
    const loner = connect(core);
    join(core, plugin, "r1", "plugin");
    join(core, agent, "r1", "agent");
    join(core, loner, "gone", "agent");
    core.handleClose(loner);

    const asker = connect(core);
    core.handleMessage(asker, JSON.stringify({ type: "list_rooms", id: "q1" }));
    const result = asker.ofType("list_rooms_result")[0];
    expect(result.id).toBe("q1");
    expect(result.rooms).toEqual([{ room: "r1", hasPlugin: true, agentCount: 1 }]);
  });

  test("list_rooms carries the plugin's fileName when provided", () => {
    const core = new RelayCore<FakeSocket>();
    const plugin = connect(core);
    core.handleMessage(plugin, JSON.stringify({
      type: "join", id: "j1", room: "r1", role: "plugin", meta: { fileName: "Landing v2" },
    }));
    const asker = connect(core);
    core.handleMessage(asker, JSON.stringify({ type: "list_rooms", id: "q" }));
    expect(asker.ofType("list_rooms_result")[0].rooms).toEqual([
      { room: "r1", hasPlugin: true, agentCount: 0, fileName: "Landing v2" },
    ]);
  });

  test("message broadcasts to peers but not the sender, and requires membership", () => {
    const core = new RelayCore<FakeSocket>();
    const a = connect(core);
    const b = connect(core);
    join(core, a, "r1", "agent");
    join(core, b, "r1", "plugin");

    core.handleMessage(a, JSON.stringify({ type: "message", room: "r1", message: { id: "m1", command: "ping", params: {} } }));
    expect(b.ofType("broadcast").length).toBe(1);
    expect(a.ofType("broadcast").length).toBe(0);

    const stranger = connect(core);
    core.handleMessage(stranger, JSON.stringify({ type: "message", room: "r1", message: { id: "m2" } }));
    expect(stranger.ofType("error").at(-1)?.message).toBe("Must join room first");
    expect(b.ofType("broadcast").length).toBe(1);
  });

  test("a second plugin in a room takes it over; the first is told and gets no more commands", () => {
    const core = new RelayCore<FakeSocket>();
    const agent = connect(core);
    const older = connect(core);
    const newer = connect(core);
    join(core, agent, "r1", "agent");
    join(core, older, "r1", "plugin");
    join(core, newer, "r1", "plugin");

    expect(older.ofType("superseded")).toEqual([{ type: "superseded", room: "r1" }]);
    expect(newer.ofType("superseded")).toEqual([]);
    const peers = agent.ofType("presence").at(-1)?.peers as Array<{ role: string }>;
    expect(peers.map((p) => p.role).sort()).toEqual(["agent", "plugin"]);

    core.handleMessage(agent, JSON.stringify({ type: "message", room: "r1", message: { id: "m1", command: "create_node", params: {} } }));
    expect(newer.ofType("broadcast").length).toBe(1);
    expect(older.ofType("broadcast").length).toBe(0);
    core.handleMessage(older, JSON.stringify({ type: "message", room: "r1", message: { id: "m1", result: {} } }));
    expect(older.ofType("error").at(-1)?.message).toBe("Must join room first");
  });

  // After the relay restarts, every open panel dials back in whatever order
  // their timers fire; the room stays with the panel opened last
  test("a panel opened earlier that rejoins after the newer one does not take the room back", () => {
    const core = new RelayCore<FakeSocket>();
    const agent = connect(core);
    const older = connect(core);
    const newer = connect(core);
    join(core, agent, "r1", "agent");
    join(core, newer, "r1", "plugin", { openedAt: 2000 });
    join(core, older, "r1", "plugin", { openedAt: 1000 });

    expect(older.ofType("superseded")).toEqual([{ type: "superseded", room: "r1" }]);
    expect(newer.ofType("superseded")).toEqual([]);
    core.handleMessage(agent, JSON.stringify({ type: "message", room: "r1", message: { id: "m1", command: "create_node", params: {} } }));
    expect(newer.ofType("broadcast").length).toBe(1);
    expect(older.ofType("broadcast").length).toBe(0);
  });

  test("a panel that does not say when it was opened takes over as before", () => {
    const core = new RelayCore<FakeSocket>();
    const older = connect(core);
    const newer = connect(core);
    join(core, newer, "r1", "plugin", { openedAt: 2000 });
    join(core, older, "r1", "plugin");
    expect(newer.ofType("superseded")).toEqual([{ type: "superseded", room: "r1" }]);
  });

  test("a plugin joining again on its own socket is not told it was taken over", () => {
    const core = new RelayCore<FakeSocket>();
    const plugin = connect(core);
    join(core, plugin, "r1", "plugin");
    join(core, plugin, "r1", "plugin");
    expect(plugin.ofType("superseded")).toEqual([]);
  });

  test("unknown roles are tracked as 'unknown' (backward compatibility)", () => {
    const core = new RelayCore<FakeSocket>();
    const legacy = connect(core);
    core.handleMessage(legacy, JSON.stringify({ type: "join", id: "j", room: "r1" }));
    expect(legacy.ofType("presence").at(-1)?.peers).toEqual([{ role: "unknown", meta: undefined }]);
  });
});

describe("RelayCore stale sweep", () => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  test("touch keeps a quiet socket open; an untouched one is swept", async () => {
    const core = new RelayCore<FakeSocket>();
    const quiet = connect(core);
    const answering = connect(core);
    core.startStaleCleanup(100, 20);
    try {
      for (let i = 0; i < 10; i++) {
        await wait(30);
        core.touch(answering);
      }
    } finally {
      core.stop();
    }
    expect(quiet.closed).toBe(true);
    expect(answering.closed).toBe(false);
  });

  test("touch does not bring back a socket that already closed", async () => {
    const core = new RelayCore<FakeSocket>();
    const ws = connect(core);
    core.handleClose(ws);
    core.touch(ws);
    core.startStaleCleanup(0, 10);
    try {
      await wait(40);
    } finally {
      core.stop();
    }
    expect(ws.closed).toBe(false);
  });
});

describe("isAllowedOrigin", () => {
  test("clients that send no Origin (the MCP server, doctor) are let in", () => {
    expect(isAllowedOrigin(undefined)).toBe(true);
    expect(isAllowedOrigin(null)).toBe(true);
    expect(isAllowedOrigin("")).toBe(true);
  });

  test("the plugin panel's sandboxed iframe sends the opaque origin null", () => {
    expect(isAllowedOrigin("null")).toBe(true);
  });

  test("web pages are refused, localhost ones included", () => {
    expect(isAllowedOrigin("http://localhost:3000")).toBe(false);
    expect(isAllowedOrigin("http://127.0.0.1:9055")).toBe(false);
    expect(isAllowedOrigin("https://example.com")).toBe(false);
    expect(isAllowedOrigin("https://www.figma.com")).toBe(false);
  });
});
