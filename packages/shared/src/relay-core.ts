// Transport-agnostic relay logic shared by the standalone Bun relay and the
// relay embedded in the MCP server (Node/ws). The transport layer only needs
// to call handleOpen/handleMessage/handleClose with a socket that can send().

export interface RelaySocket {
  send(data: string): void;
  close(): void;
}

export type PeerRole = "plugin" | "agent" | "unknown";

export interface PeerInfo {
  role: PeerRole;
  meta?: Record<string, unknown>;
}

export interface RoomSummary {
  room: string;
  hasPlugin: boolean;
  agentCount: number;
  /** File name reported by the plugin peer, when known */
  fileName?: string;
}

/**
 * What the relay tells the panel about the stored Figma token. A bare boolean
 * used to mean "a token string exists", which lit the lamp green for tokens
 * that had expired months ago; `valid` is what the panel should colour by.
 * `true`/`false` still arrive from older servers.
 */
export type RelayTokenFeature =
  | boolean
  | { present: boolean; valid: boolean | null; handle?: string; reason?: string };

export interface RelayCoreOptions {
  version?: string;
  log?: (message: string) => void;
  /**
   * Read at answer time, not construction time, so `figma-relai login` shows
   * up in the panel on the next hello instead of after a restart.
   */
  features?: () => { token?: RelayTokenFeature };
}

/**
 * Whether a WebSocket upgrade carrying this Origin header may reach the relay.
 *
 * Browsers attach an Origin to every WebSocket handshake; other clients (the
 * MCP server, the doctor command) send none. The Figma plugin's panel runs in
 * a sandboxed iframe, whose origin is opaque and serialized as "null". Any
 * other origin is a web page, and a page served from localhost could
 * otherwise list every room and file name, then join a room and send
 * commands. Opaque origins cannot be told apart, so this narrows who can
 * connect; it is not authentication.
 */
export function isAllowedOrigin(origin: string | null | undefined): boolean {
  return origin === undefined || origin === null || origin === "" || origin === "null";
}

export class RelayCore<S extends RelaySocket = RelaySocket> {
  private rooms = new Map<string, Map<S, PeerInfo>>();
  private lastActivity = new Map<S, number>();
  private staleTimer: ReturnType<typeof setInterval> | null = null;
  private version: string;
  private log: (message: string) => void;
  private features: (() => { token?: RelayTokenFeature }) | null;

  constructor(options: RelayCoreOptions = {}) {
    this.version = options.version ?? "unknown";
    this.log = options.log ?? (() => {});
    this.features = options.features ?? null;
  }

  handleOpen(ws: S): void {
    this.lastActivity.set(ws, Date.now());
    this.send(ws, { type: "system", message: "Please join a room to start" });
  }

  handleMessage(ws: S, raw: string): void {
    this.lastActivity.set(ws, Date.now());

    let data: {
      type?: string;
      id?: string;
      room?: string;
      role?: string;
      meta?: Record<string, unknown>;
      message?: unknown;
    };
    try {
      data = JSON.parse(raw);
    } catch {
      this.send(ws, { type: "error", message: "Invalid JSON" });
      return;
    }

    switch (data.type) {
      case "hello": {
        // Identity probe so clients can verify they reached a Relai relay
        const hello: Record<string, unknown> = {
          type: "hello",
          server: "figma-relai",
          version: this.version,
        };
        if (this.features) {
          try {
            hello.features = this.features();
          } catch {
            // A capability probe must never take the handshake down with it
          }
        }
        this.send(ws, hello);
        return;
      }

      case "join": {
        const room = data.room;
        if (!room || typeof room !== "string") {
          this.send(ws, { type: "error", message: "Room name required" });
          return;
        }

        const role: PeerRole =
          data.role === "plugin" || data.role === "agent" ? data.role : "unknown";
        const peers = this.roomPeers(room);
        // One plugin per room: the same file opened twice would otherwise run
        // every command twice. The newest panel is the one the designer just
        // opened, so it takes over; the older one leaves the room and is told
        // why. Its socket is left open: a panel too old to know this message
        // would otherwise redial and take the room back.
        // Newest means opened last, not connected last: after the relay
        // restarts, every open panel dials back in whatever order its timer
        // fires, so a panel that says when it was opened and is older than the
        // one in the room is the one turned away.
        if (role === "plugin") {
          const openedAt = (meta: unknown) => {
            const at = (meta as { openedAt?: unknown } | undefined)?.openedAt;
            return typeof at === "number" ? at : undefined;
          };
          const mine = openedAt(data.meta);
          for (const [other, info] of peers) {
            if (other === ws || info.role !== "plugin") continue;
            const theirs = openedAt(info.meta);
            if (mine !== undefined && theirs !== undefined && theirs > mine) {
              this.send(ws, { type: "superseded", room });
              this.log(`A plugin opened earlier asked to join "${room}"; the newer one keeps it`);
              return;
            }
          }
          for (const [other, info] of peers) {
            if (other === ws || info.role !== "plugin") continue;
            peers.delete(other);
            this.send(other, { type: "superseded", room });
            this.log(`A newer plugin took over "${room}"`);
          }
        }
        peers.set(ws, { role, meta: data.meta });
        this.log(`Client joined "${room}" as ${role} (${peers.size} clients)`);

        this.send(ws, { type: "system", message: `Joined room: ${room}`, room });
        // Response with the request id so the MCP server resolves its promise
        this.send(ws, {
          type: "system",
          message: { id: data.id, result: `Connected to room: ${room}` },
          room,
        });

        this.broadcastPresence(room);
        return;
      }

      case "list_rooms": {
        const rooms: RoomSummary[] = [];
        for (const [room, peers] of this.rooms) {
          if (peers.size === 0) continue;
          const pluginPeer = [...peers.values()].find((p) => p.role === "plugin");
          const fileName =
            typeof pluginPeer?.meta?.fileName === "string" ? pluginPeer.meta.fileName : undefined;
          rooms.push({
            room,
            hasPlugin: pluginPeer !== undefined,
            agentCount: [...peers.values()].filter((p) => p.role === "agent").length,
            ...(fileName ? { fileName } : {}),
          });
        }
        this.send(ws, { type: "list_rooms_result", id: data.id, rooms });
        return;
      }

      case "message": {
        const room = data.room;
        if (!room || typeof room !== "string") {
          this.send(ws, { type: "error", message: "Room name required" });
          return;
        }
        if (!this.rooms.get(room)?.has(ws)) {
          this.send(ws, { type: "error", message: "Must join room first" });
          return;
        }

        const payload = JSON.stringify({
          type: "broadcast",
          message: data.message,
          sender: "peer",
          room,
        });
        const count = this.broadcast(ws, room, payload);
        if (count === 0) this.log(`No peers in "${room}" to receive message`);
        return;
      }

      case "progress_update": {
        const room = data.room;
        if (room && typeof room === "string" && this.rooms.get(room)?.has(ws)) {
          this.broadcast(ws, room, raw);
        }
        return;
      }
    }
  }

  // A transport-level sign of life (a pong) counts as activity. Browsers
  // answer pings in the network stack, so a plugin whose page is hidden and
  // whose timers are throttled stays connected instead of being swept as
  // stale. A socket that already closed is not brought back.
  touch(ws: S): void {
    if (this.lastActivity.has(ws)) this.lastActivity.set(ws, Date.now());
  }

  handleClose(ws: S): void {
    this.lastActivity.delete(ws);
    const affected: string[] = [];
    for (const [room, peers] of this.rooms) {
      if (peers.delete(ws)) affected.push(room);
      if (peers.size === 0) this.rooms.delete(room);
    }
    for (const room of affected) this.broadcastPresence(room);
  }

  // Periodically close connections with no activity (heartbeat)
  startStaleCleanup(staleTimeoutMs = 120000, checkIntervalMs = 30000): void {
    this.staleTimer = setInterval(() => {
      const now = Date.now();
      for (const [ws, lastTime] of this.lastActivity) {
        if (now - lastTime > staleTimeoutMs) {
          this.log("Closing stale connection");
          try {
            ws.close();
          } catch {
            // Already closed
          }
          this.handleClose(ws);
        }
      }
    }, checkIntervalMs);
  }

  stop(): void {
    if (this.staleTimer) {
      clearInterval(this.staleTimer);
      this.staleTimer = null;
    }
  }

  private roomPeers(room: string): Map<S, PeerInfo> {
    let peers = this.rooms.get(room);
    if (!peers) {
      peers = new Map();
      this.rooms.set(room, peers);
    }
    return peers;
  }

  // Presence goes to every member (including the newcomer) so both the plugin
  // UI and the MCP server always know who is in the room
  private broadcastPresence(room: string): void {
    const peers = this.rooms.get(room);
    if (!peers) return;
    const payload = JSON.stringify({
      type: "presence",
      room,
      peers: [...peers.values()].map((p) => ({ role: p.role, meta: p.meta })),
    });
    for (const ws of peers.keys()) {
      try {
        ws.send(payload);
      } catch {
        // Ignore send failures; close handler will clean up
      }
    }
  }

  private broadcast(sender: S, room: string, payload: string): number {
    const peers = this.rooms.get(room);
    if (!peers) return 0;
    let count = 0;
    for (const ws of peers.keys()) {
      if (ws === sender) continue;
      try {
        ws.send(payload);
        count++;
      } catch {
        // Ignore send failures; close handler will clean up
      }
    }
    return count;
  }

  private send(ws: S, data: unknown): void {
    try {
      ws.send(JSON.stringify(data));
    } catch {
      // Ignore send failures
    }
  }
}
