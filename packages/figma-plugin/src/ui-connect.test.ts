import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// The panel's connect() lifted out of ui.html verbatim and run against a
// stand-in socket, to see what it does when the relay hands the room to a
// newer panel on the same file.
const html = readFileSync(join(import.meta.dir, "..", "ui.html"), "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)![1];
const connectSource = script.match(/function connect\(\) \{[\s\S]*?\n {4}\}/)![0];
const byHandSource = script.match(/function connectByHand\(\) \{[\s\S]*?\n {4}\}/)![0];

class FakeSocket {
  static last: FakeSocket;
  sent: unknown[] = [];
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onclose?: () => void;
  onerror?: () => void;
  constructor(public url: string) {
    FakeSocket.last = this;
  }
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.onclose?.();
  }
}

function panel() {
  const statuses: string[] = [];
  const timers: unknown[] = [];
  const noop = () => {};
  const run = new Function(
    "WebSocket",
    "setSetupStatus",
    "setTimeout",
    "stubs",
    `var ws = null, roomName = 'room-1', fileName = 'File', portIndex = 0, reconnectTimer = null;
     var wantConnection = false, failedOnce = false, everConnected = false, supersededNow = false;
     var relayUp = false, agentPresent = false, tokenPresent = null, chosenAt = 1000;
     var refreshRoom = stubs.noop, showConnected = stubs.noop, showSetup = stubs.noop;
     var postRelayState = stubs.noop, renderToken = stubs.noop, renderRelay = stubs.noop;
     var renderAgent = stubs.noop, feedAdd = stubs.noop, parent = { postMessage: stubs.noop };
     function currentPort() { return 9055; }
     function relaiVersion() { return '0.0.0'; }
     ${connectSource}
     ${byHandSource}
     return {
       connect: connect,
       connectByHand: connectByHand,
       wants: function () { return wantConnection; },
     };`
  );
  const api = run(
    FakeSocket,
    (s: string) => statuses.push(s),
    (f: unknown) => {
      timers.push(f);
      return timers.length;
    },
    { noop }
  ) as { connect: () => void; connectByHand: () => void; wants: () => boolean };
  return { ...api, statuses, timers };
}

describe("panel taken over by a newer panel on the same file", () => {
  test("says so and stays down instead of redialing", () => {
    const p = panel();
    p.connect();
    const ws = FakeSocket.last;
    ws.onopen!();
    ws.onmessage!({ data: JSON.stringify({ type: "superseded", room: "room-1" }) });

    expect(p.statuses.at(-1)).toBe("superseded");
    expect(p.wants()).toBe(false);
    expect(p.timers).toEqual([]);
  });

  // The relay keeps the room with the panel chosen last: opened last, or
  // connected by hand since. A redial after a restart keeps the old time.
  test("the join says when the designer chose this panel; a redial keeps it, Connect renews it", () => {
    const p = panel();
    const joinedAt = () => (FakeSocket.last.sent.find((m) => (m as { type: string }).type === "join") as { meta: { openedAt: number } }).meta.openedAt;
    p.connect();
    FakeSocket.last.onopen!();
    expect(joinedAt()).toBe(1000);
    FakeSocket.last.close();
    p.connect();
    FakeSocket.last.onopen!();
    expect(joinedAt()).toBe(1000);
    p.connectByHand();
    FakeSocket.last.onopen!();
    expect(joinedAt()).toBeGreaterThan(1000);
  });

  test("a dropped link still redials", () => {
    const p = panel();
    p.connect();
    const ws = FakeSocket.last;
    ws.onopen!();
    ws.close();

    expect(p.wants()).toBe(true);
    expect(p.timers).toHaveLength(1);
  });
});
