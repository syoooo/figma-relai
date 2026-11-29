// The context every driver gets, in both modes:
//   fake  the plugin runs in the fake host (test/smoke/run.mjs); designer steps are done
//         by the driver's own panel actions and judged from the panel's DOM
//   real  the plugin runs in Figma (test/smoke/real/daemon.mjs); designer steps wait for
//         the person at the keyboard (`node test/smoke/real/run.mjs go ...`)
// Calls carry the target (room + expect_file) unless a driver says otherwise, results
// are normalized, and every check, call, step and verdict lands in out/<id>.json.
import fs from 'node:fs';
import path from 'node:path';

export const META_KEY = 'io.github.syoooo.figma-relai/call';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Flatten a tools/call result into what the drivers compare. */
export function norm(res, ms) {
  if (res?.thrown) return { ms, thrown: res.thrown, texts: [], text: '', receipts: [], isError: true };
  const content = res?.content ?? [];
  const texts = content.filter((c) => c.type === 'text').map((c) => c.text);
  const receipts = texts.filter((t) => t.startsWith('[relai]'));
  const body = texts.filter((t) => !t.startsWith('[relai]'));
  const meta = res?._meta?.[META_KEY];
  let json;
  try {
    json = JSON.parse(body[0] ?? '');
  } catch {}
  return {
    ms,
    isError: !!res?.isError,
    texts,
    text: body.join('\n'),
    receipts,
    json,
    meta,
    outcome: meta?.outcome,
    code: meta?.error?.code,
    items: meta?.calls?.[0]?.items,
    law: meta?.calls?.flatMap((c) => c.law ?? []) ?? [],
    totalChars: texts.reduce((n, t) => n + t.length, 0),
  };
}

/** Thrown when a fake run reaches a designer step the driver has no panel action for. */
export class ManualStep extends Error {}

/**
 * mode: 'fake' | 'real'
 * server: makeServer() result
 * host: the fake host (fake mode only): { panel(which), close(which), open(which), file(which), notifications(which) }
 * ask(kind, message): real mode only, resolves with { verdict, note } when the person answers
 * fixtures: { get(), save(patch) }
 */
export function makeCtx({ id, outDir, mode, server, target, host, ask, fixtures, opts = {} }) {
  const outFile = path.join(outDir, `${id}.json`);
  const rec = { id, mode, title: '', startedAt: new Date().toISOString(), status: 'running', checks: [], calls: [], steps: [], notes: {} };
  const save = () => fs.writeFileSync(outFile, JSON.stringify(rec, null, 2));
  const background = [];
  save();

  const withTarget = (args, which) => {
    if (which === false) return args;
    const room = which === 'b' ? target.roomB : target.room;
    const file = which === 'b' ? target.fileB : target.file;
    return { ...(room ? { room } : {}), ...(file ? { expect_file: file } : {}), ...args };
  };

  // prep is awaited before the driver goes on; react starts then and runs alongside it
  const step = async (kind, message, prep, react) => {
    rec.steps.push({ kind, message, at: new Date().toISOString(), auto: mode === 'fake' ? !!(prep || react) : undefined });
    save();
    if (mode === 'real') return ask(kind, message);
    if (!prep && !react) throw new ManualStep(message);
    const failed = (e) => ctx.check(`designer step: ${message.slice(0, 80)}`, false, String(e?.stack ?? e).slice(0, 400));
    if (prep) await Promise.resolve().then(() => prep(host)).catch(failed);
    if (react) background.push(Promise.resolve().then(() => react(host)).catch(failed));
    return {};
  };

  const ctx = {
    mode,
    target,
    opts,
    sleep,
    norm,
    host,
    meta(m) {
      rec.title = m.title ?? '';
      rec.needs = m.needs ?? [];
      save();
    },
    /** One tool call. opt.target: true (default) | false (no room/expect_file) | 'b' (the second file) | 'file' (expect_file only). */
    async call(tool, args = {}, opt = {}) {
      let full = args;
      if (opt.target === 'file') full = { ...(target.file ? { expect_file: target.file } : {}), ...args };
      else full = withTarget(args, opt.target ?? true);
      const t0 = Date.now();
      let res;
      try {
        if (!server.client) throw new Error('MCP server is not running');
        res = await server.client.callTool({ name: tool, arguments: full }, undefined, { timeout: opt.timeoutMs ?? 200000 });
      } catch (e) {
        res = { thrown: String(e?.message ?? e) };
      }
      const r = norm(res, Date.now() - t0);
      Object.defineProperty(r, 'raw', { value: res }); // images and anything else norm() drops
      rec.calls.push({ note: opt.note, tool, args: full, at: new Date(t0).toISOString(), ms: r.ms, res });
      save();
      return r;
    },
    script(code, opt = {}) {
      const { timeoutMs, ...rest } = opt;
      return ctx.call('execute_figma', { code, description: opt.description ?? `relai-smoke ${id}`, ...(timeoutMs ? { timeoutMs } : {}) }, rest);
    },
    batch(commands, opt = {}) {
      return ctx.call('batch_execute', { commands }, opt);
    },
    check(label, ok, detail) {
      rec.checks.push({ label, kind: 'auto', ok: !!ok, detail: detail === undefined ? undefined : JSON.stringify(detail).slice(0, 600) });
      console.log(`${ok ? 'PASS' : 'FAIL'} ${id} ${label}`);
      save();
      return !!ok;
    },
    note(key, value) {
      rec.notes[key] = value;
      save();
    },
    /**
     * The designer does something before the driver goes on. In the fake host `prep(host)`
     * does it and is awaited, then `react(host)` starts and runs alongside the driver
     * (answering the card the next call brings, closing the plugin mid-call). In Figma
     * the person does both and answers go.
     */
    pause(message, prep, react) {
      return step('pause', message, prep, react);
    },
    /** A pause whose fake-host part is all reaction: pause(message, null, react). */
    arm(message, react) {
      return step('pause', message, null, react);
    },
    /**
     * The designer judges what the panel shows. In the fake host `judge(host)` returns
     * true / false (or { ok, detail }); a look with no judge is left for a person and
     * recorded as unjudged. In Figma the person answers go ok|ng.
     */
    async look(question, judge) {
      if (mode === 'real') {
        const v = await ask('look', question);
        const ok = v.verdict === 'ok';
        rec.checks.push({ label: question, kind: 'person', ok, verdict: v.verdict ?? 'none', note: v.note });
        save();
        return ok;
      }
      await Promise.all(background.splice(0));
      if (!judge) {
        rec.checks.push({ label: question, kind: 'unjudged', ok: true, unjudged: true });
        save();
        return true;
      }
      let out;
      try {
        out = await judge(host);
      } catch (e) {
        out = { ok: false, detail: String(e?.stack ?? e).slice(0, 400) };
      }
      const ok = typeof out === 'object' && out !== null ? !!out.ok : !!out;
      rec.checks.push({ label: question, kind: 'panel', ok, detail: typeof out === 'object' && out?.detail !== undefined ? JSON.stringify(out.detail).slice(0, 600) : undefined });
      console.log(`${ok ? 'PASS' : 'FAIL'} ${id} [panel] ${question}`);
      save();
      return ok;
    },
    /** Wait for the designer steps started with arm(). */
    settle() {
      return Promise.all(background.splice(0));
    },
    fx: () => fixtures.get(),
    saveFx: (patch) => fixtures.save(patch),
    need(...keys) {
      const fx = fixtures.get();
      const missing = keys.filter((k) => fx[k] === undefined);
      if (missing.length) throw new Error(`fixtures missing ${missing.join(', ')}: run setup first`);
      return fx;
    },
    /** Kill the server process (the relay goes with it when it hosts), then start a new one. */
    async restartServer() {
      await server.stop();
      await sleep(500);
      await server.start();
    },
    stopServer: () => server.stop(),
    startServer: () => server.start(),
    serverLog: (sinceTs) => server.log(sinceTs),
    /** When the server first logged a line matching re since sinceTs (ms), or undefined. */
    serverLogAt: (sinceTs, re) => server.logAt(sinceTs, re),
    async listTools() {
      const { tools } = await server.client.listTools();
      return tools;
    },
    /** The live rooms the relay lists (join_room without a room). */
    rooms() {
      return ctx.call('join_room', {}, { target: false, note: 'list rooms' });
    },
    /** A COLOR variable to aim approval cards at; deleting it is ghost-risk. */
    async makeVar(name) {
      const r = await ctx.script(
        `let c = (await figma.variables.getLocalVariableCollectionsAsync()).find((x) => x.name === "relai-smoke");
         if (!c) c = figma.variables.createVariableCollection("relai-smoke");
         const v = figma.variables.createVariable(${JSON.stringify(name)}, c, "COLOR");
         v.setValueForMode(c.modes[0].modeId, { r: 1, g: 0, b: 0, a: 1 });
         return { id: v.id, collectionId: c.id };`,
        { note: `make variable ${name}` }
      );
      const out = r.json?.result ?? r.json;
      if (!out?.id) throw new Error(`could not make a variable: ${r.text.slice(0, 200)}`);
      return out.id;
    },
    async varExists(varId) {
      // getVariableByIdAsync still returns a variable after remove(); the local list does not.
      const r = await ctx.script(`return (await figma.variables.getLocalVariablesAsync()).some((x) => x.id === ${JSON.stringify(varId)});`, { note: 'variable exists?' });
      return /true/.test(r.text);
    },
    guards() {
      return ctx.call('manage_pages', { action: 'list_guards' }, { note: 'list guards' });
    },
    /** Whether a list_guards result marks the page guarded (the list names every page). */
    guarded(listResult, pageId) {
      return !!listResult.json?.pages?.some((p) => p.id === pageId && p.guarded === true);
    },
    /** Refuse to run against anything but the named file. */
    async gate() {
      const r = await ctx.call('get_document_overview', {}, { note: 'gate: right file?' });
      if (r.isError) throw new Error(`gate failed (${r.code ?? r.thrown ?? 'error'}): ${(r.text || r.thrown || '').slice(0, 300)}`);
    },
    async finish(err) {
      await Promise.all(background.splice(0));
      rec.endedAt = new Date().toISOString();
      const unjudged = rec.checks.filter((c) => c.unjudged).length;
      if (err instanceof ManualStep) {
        rec.status = 'manual';
        rec.error = `needs a person: ${err.message}`;
      } else if (err) {
        rec.status = /^gate failed/.test(String(err.message)) ? 'blocked' : 'error';
        rec.error = String(err?.stack ?? err);
      } else {
        const bad = rec.checks.filter((c) => !c.ok);
        rec.status = rec.checks.length === 0 ? 'no-checks' : bad.length ? 'fail' : unjudged ? 'pass-unjudged' : 'pass';
      }
      rec.summary = `${rec.checks.filter((c) => c.ok && !c.unjudged).length}/${rec.checks.length - unjudged} pass${unjudged ? `, ${unjudged} left for a person` : ''}`;
      save();
      console.log(`${id}: ${rec.status} ${rec.summary}${rec.error ? ` — ${rec.error.split('\n')[0]}` : ''}`);
      return rec;
    },
  };
  return ctx;
}
