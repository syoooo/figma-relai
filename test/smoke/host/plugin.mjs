// One run of the plugin against a FakeFile: the built code.js in a node:vm context with
// the fake `figma` global, and the built ui.html in a headless browser (Bun.WebView).
// The two talk through a small bridge that stands in for Figma's postMessage between
// the plugin's main thread and its iframe. The panel dials the real relay itself.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createFigma } from './fake-figma.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The page script that replaces what the Figma iframe provides. */
function shim({ bridgePort, token, relayPort }) {
  return `<script>
(function () {
  var NativeWS = window.WebSocket;
  var out = [], inbox = [], open = false, loaded = false;
  var bridge = new NativeWS('ws://127.0.0.1:${bridgePort}/${token}');
  bridge.onopen = function () { open = true; out.splice(0).forEach(function (m) { bridge.send(m); }); };
  function deliver(m) { window.dispatchEvent(new MessageEvent('message', { data: { pluginMessage: m } })); }
  bridge.onmessage = function (e) { var m = JSON.parse(e.data); if (loaded) deliver(m); else inbox.push(m); };
  // Figma holds messages for the iframe until it has loaded
  window.addEventListener('load', function () { loaded = true; inbox.splice(0).forEach(deliver); });
  var host = { postMessage: function (data) {
    var s = JSON.stringify(data && data.pluginMessage);
    if (open) bridge.send(s); else out.push(s);
  } };
  window.parent = host;
  // The panel dials ws://localhost:9055-9057; 9055 goes to the relay under test
  function FakeWS(url, protocols) {
    url = String(url).replace(/^ws:\\/\\/localhost:(\\d+)/, function (_, p) { return 'ws://localhost:' + (p === '9055' ? '${relayPort}' : '9'); });
    return protocols === undefined ? new NativeWS(url) : new NativeWS(url, protocols);
  }
  FakeWS.prototype = NativeWS.prototype;
  ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED'].forEach(function (k) { FakeWS[k] = NativeWS[k]; });
  window.WebSocket = FakeWS;
  window.__smoke = { notices: [] };
})();
</script>`;
}

export class PluginRun {
  /**
   * @param {object} o
   * @param {import('./fake-figma.mjs').FakeFile} o.file
   * @param {import('./fake-figma.mjs').Machine} o.machine
   * @param {string} o.repo  repository root (built code.js and ui.html are read from it)
   * @param {number} o.relayPort
   * @param {(line: string) => void} o.log
   */
  constructor({ file, machine, repo, relayPort, log, label, onNotify }) {
    Object.assign(this, { file, machine, repo, relayPort, log, label, onNotify });
    this.closed = false;
    this.timers = new Set();
    this.toPanel = [];
    this.socket = null;
    this.size = { width: 380, height: 850 };
    // Commands the plugin was sent and has not answered yet (id → command), and answers per command
    this.pending = new Map();
    this.answered = {};
  }

  /** Wait (up to 10 s) until the plugin has answered every command sent to it and until(answered) holds. */
  async idle(until) {
    const t0 = Date.now();
    while (this.pending.size > 0 || !until(this.answered)) {
      if (Date.now() - t0 > 10000) throw new Error(`plugin: not idle after 10 s (pending ${[...this.pending.values()]}, answered ${JSON.stringify(this.answered)})`);
      await sleep(20);
    }
  }

  async start() {
    const plugin = path.join(this.repo, 'packages/figma-plugin');
    const code = fs.readFileSync(path.join(plugin, 'code.js'), 'utf8');
    const html = fs.readFileSync(path.join(plugin, 'ui.html'), 'utf8');
    this.token = Math.random().toString(36).slice(2);

    // The bridge: one socket from the page
    this.server = Bun.serve({
      port: 0,
      hostname: '127.0.0.1',
      fetch: (req, srv) => (new URL(req.url).pathname === `/${this.token}` && srv.upgrade(req) ? undefined : new Response('no', { status: 404 })),
      websocket: {
        open: (ws) => {
          this.socket = ws;
          for (const m of this.toPanel.splice(0)) ws.send(m);
        },
        message: (_ws, data) => {
          if (this.closed) return;
          let msg;
          try {
            msg = JSON.parse(String(data));
          } catch {
            return;
          }
          if (msg === undefined || msg === null) return;
          if (msg.type === 'execute-command') this.pending.set(msg.id, msg.command);
          this.api.deliver(msg);
        },
        close: () => {
          this.socket = null;
        },
      },
    });

    this.api = createFigma(this.file, this.machine, {
      post: (msg) => {
        if (this.closed) return;
        if ((msg?.type === 'command-result' || msg?.type === 'command-error') && this.pending.has(msg.id)) {
          this.answered[this.pending.get(msg.id)] = (this.answered[this.pending.get(msg.id)] ?? 0) + 1;
          this.pending.delete(msg.id);
        }
        const s = JSON.stringify(msg);
        if (this.socket) this.socket.send(s);
        else this.toPanel.push(s);
      },
      notify: (text, opts) => {
        this.log(`notify${opts?.error ? ' (error)' : ''}: ${text}`);
        this.onNotify?.({ text, error: !!opts?.error, at: Date.now() });
      },
      resize: (w, h) => {
        this.size = { width: w, height: h };
        this.view?.resize(w, h).catch?.(() => {});
      },
      close: () => void this.close(),
      show: () => {},
    });
    this.figma = this.api.figma;

    const timers = this.timers;
    const wrap = (set, clear) => [
      (fn, ms, ...a) => {
        const h = set(() => {
          timers.delete(h);
          if (!this.closed) fn(...a);
        }, ms);
        timers.add(h);
        return h;
      },
      (h) => {
        timers.delete(h);
        clear(h);
      },
    ];
    const [setT, clearT] = wrap(setTimeout, clearTimeout);
    const intervals = new Set();
    const context = vm.createContext({
      figma: this.figma,
      __html__: html,
      console: {
        log: (...a) => this.log(`plugin: ${a.map(String).join(' ')}`),
        warn: (...a) => this.log(`plugin warn: ${a.map(String).join(' ')}`),
        error: (...a) => this.log(`plugin error: ${a.map((x) => (x?.stack ? x.stack : String(x))).join(' ')}`),
        info: () => {},
        debug: () => {},
      },
      setTimeout: setT,
      clearTimeout: clearT,
      setInterval: (fn, ms, ...a) => {
        const h = setInterval(() => !this.closed && fn(...a), ms);
        intervals.add(h);
        return h;
      },
      clearInterval: (h) => {
        intervals.delete(h);
        clearInterval(h);
      },
    });
    this.intervals = intervals;
    vm.runInContext(code, context, { filename: 'code.js' });

    // The panel
    const page = html.replace(/<head>/i, `<head>${shim({ bridgePort: this.server.port, token: this.token, relayPort: this.relayPort })}`);
    // Figma lets a plugin iframe (origin "null") dial localhost; Chrome's local network
    // access checks would refuse a data: page, so they are off here
    this.view = new Bun.WebView({
      // On Linux runners Chrome's own sandbox needs user namespaces the runner may not allow
      backend: { type: 'chrome', argv: ['--disable-features=LocalNetworkAccessChecks', ...(process.platform === 'linux' ? ['--no-sandbox'] : [])] },
      width: this.size.width,
      height: this.size.height,
    });
    await this.view.navigate(`data:text/html;base64,${Buffer.from(page).toString('base64')}`);
    // Chrome takes the width and height above for its window, and on Linux the page inside
    // comes out shorter; resize() sizes the page itself, as Figma sizes the plugin's iframe
    await this.view.resize(this.size.width, this.size.height);
    return this;
  }

  /** Close the plugin the way the designer does: Figma fires "close", then the iframe goes. */
  async close() {
    if (this.closed) return;
    this.api.fire('close');
    this.closed = true;
    for (const h of this.timers) clearTimeout(h);
    for (const h of this.intervals) clearInterval(h);
    this.api.detach();
    try {
      this.view?.close();
    } catch {}
    this.server?.stop(true);
    await sleep(100);
  }

  /** Evaluate an expression in the panel. */
  async eval(expr) {
    return this.view.evaluate(expr);
  }
}
