// The fake host one driver runs against: a machine (shared clientStorage), up to two
// files, and the plugin opened on each. Drivers reach it as ctx.host; designer steps
// use the panel helpers below.
import { FakeFile, Machine } from './fake-figma.mjs';
import { PluginRun } from './plugin.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Helpers over one open panel. Every expression runs in the panel page. */
export class Panel {
  constructor(run) {
    this.run = run;
  }
  /** Evaluate a function in the page: panel.do((a, b) => ..., a, b). Returns its JSON value. */
  async do(fn, ...args) {
    const src = `(async () => JSON.stringify(await (${fn})(...${JSON.stringify(args)})))()`;
    const out = await this.run.view.evaluate(src);
    return out === undefined || out === null ? out : JSON.parse(out);
  }
  /** Poll until fn(...args) in the page returns something truthy; returns it. */
  async waitFor(fn, { timeout = 15000, every = 100, label } = {}, ...args) {
    const t0 = Date.now();
    for (;;) {
      const v = await this.do(fn, ...args).catch(() => undefined);
      if (v) return v;
      if (Date.now() - t0 > timeout) throw new Error(`panel: timed out after ${timeout} ms waiting for ${label ?? String(fn).slice(0, 120)}`);
      await sleep(every);
    }
  }
  /** Click the first element matching selector, after it is there and shown. */
  async click(selector, { timeout = 15000 } = {}) {
    await this.waitFor((s) => {
      const el = document.querySelector(s);
      return !!el && el.offsetParent !== null && !el.disabled;
    }, { timeout, label: selector }, selector);
    await this.do((s) => {
      const el = document.querySelector(s);
      el.scrollIntoView({ block: 'center' });
      el.click();
      return true;
    }, selector);
  }
  text(selector) {
    return this.do((s) => document.querySelector(s)?.textContent ?? null, selector);
  }
  /** Resize the panel the way its grip does (the window-resize message) and wait for Figma's answer. */
  async resize(width, height) {
    await this.do((w, h) => {
      parent.postMessage({ pluginMessage: { type: 'window-resize', width: w, height: h } }, '*');
      return true;
    }, width, height);
    await sleep(300);
  }
  get connected() {
    return this.do(() => typeof relayUp !== 'undefined' && relayUp === true && !!roomName);
  }
  get room() {
    return this.do(() => roomName);
  }
}

export class FakeHost {
  constructor({ repo, relayPort, log, files = ['Smoke file A', 'Smoke file B'] }) {
    this.repo = repo;
    this.relayPort = relayPort;
    this.log = log;
    this.machine = new Machine();
    this.files = { a: new FakeFile(files[0]), b: new FakeFile(files[1]) };
    this.runs = { a: null, b: null };
    this.notices = { a: [], b: [] };
  }
  file(which = 'a') {
    return this.files[which];
  }
  /** Open the plugin on a file and wait until its panel is on the relay. */
  async openPlugin(which = 'a', { waitConnected = true } = {}) {
    if (this.runs[which] && !this.runs[which].closed) return this.runs[which];
    const run = new PluginRun({ file: this.files[which], machine: this.machine, repo: this.repo, relayPort: this.relayPort, log: (l) => this.log(`[${which}] ${l}`), label: which, onNotify: (n) => this.notices[which].push(n) });
    await run.start();
    this.runs[which] = run;
    if (waitConnected) await this.panel(which).waitFor(() => typeof relayUp !== 'undefined' && relayUp === true && !!roomName, { timeout: 20000, label: 'panel on the relay' });
    return run;
  }
  async closePlugin(which = 'a') {
    await this.runs[which]?.close();
  }
  isOpen(which = 'a') {
    return !!this.runs[which] && !this.runs[which].closed;
  }
  panel(which = 'a') {
    const run = this.runs[which];
    if (!run || run.closed) throw new Error(`the plugin is not open on file ${which}`);
    return new Panel(run);
  }
  /** Figma toasts (figma.notify) on a file, across plugin runs. */
  notifications(which = 'a') {
    return this.notices[which];
  }
  async close() {
    for (const w of ['a', 'b']) await this.closePlugin(w);
  }
}
