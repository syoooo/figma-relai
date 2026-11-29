// Runs the smoke drivers against the fake host: for each item a fresh server (real
// dist/index.js, its embedded relay on a side port, throwaway state), a fresh fake file
// with the built plugin open in it, the item's fixtures (drivers/setup.mjs) when it
// needs them, then the driver. Results land in <out>/<id>.json and <out>/summary.json.
//
//   bun test/smoke/run.mjs                 the fast tier (every item without meta.slow)
//   bun test/smoke/run.mjs --tier full     every item
//   bun test/smoke/run.mjs i082 i084       just these
//   --out <dir>   where results go (default test/smoke/out)
//
// Needs Bun (Bun.WebView drives the panel in Chrome or Chromium; BUN_CHROME_PATH picks
// one) and Node for the server (RELAI_SMOKE_NODE picks one). Build first: bun run build.
// Exit 1 when an item fails or errors; items that still need a person do not fail it.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { makeServer, REPO } from './lib/mcp.mjs';
import { makeCtx } from './lib/ctx.mjs';
import { FakeHost } from './host/index.mjs';

const D = path.dirname(new URL(import.meta.url).pathname);
const argv = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = argv.indexOf(`--${name}`);
  if (i < 0) return dflt;
  const v = argv[i + 1];
  argv.splice(i, 2);
  return v;
};
const tier = opt('tier', 'fast');
const outDir = path.resolve(opt('out', path.join(D, 'out')));
const only = argv.filter((a) => !a.startsWith('--'));
fs.mkdirSync(outDir, { recursive: true });

if (!process.versions.bun) {
  console.error('run.mjs drives the panel with Bun.WebView: run it with bun');
  process.exit(2);
}
// Nobody touches the Mac during a run, so it may sleep mid-item; on wake every timer
// fires at once and an item fails on minutes it never ran. caffeinate ends with this
// process; -s also holds a wake that the system started on its own.
if (process.platform === 'darwin') spawn('caffeinate', ['-i', '-s', '-w', String(process.pid)], { stdio: 'ignore' }).unref();
for (const f of ['packages/figma-plugin/code.js', 'packages/mcp-server/dist/index.js']) {
  if (!fs.existsSync(path.join(REPO, f))) {
    console.error(`${f} is missing: run bun run build first`);
    process.exit(2);
  }
}

const freePort = () =>
  new Promise((res, rej) => {
    const s = net.createServer();
    s.once('error', rej);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => res(port));
    });
  });

const driverIds = fs
  .readdirSync(path.join(D, 'drivers'))
  .filter((f) => f.endsWith('.mjs'))
  .map((f) => f.replace(/\.mjs$/, ''))
  .sort();
const load = async (id) => import(pathToFileURL(path.join(D, 'drivers', `${id}.mjs`)).href);

async function runItem(id) {
  const mod = await load(id);
  const meta = mod.meta ?? {};
  const logFile = fs.createWriteStream(path.join(outDir, `${id}.log`));
  const log = (l) => logFile.write(`${new Date().toISOString()} ${l}\n`);
  const port = await freePort();
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'relai-smoke-'));
  const server = makeServer({ port, stateDir, env: { FIGMA_TOKEN: '' }, onLog: (t) => log(`server: ${t.trimEnd()}`) });
  const host = new FakeHost({ repo: REPO, relayPort: port, log });
  let fx = {};
  const fixtures = { get: () => fx, save: (p) => void (fx = { ...fx, ...p }) };
  let rec;
  const deadline = meta.timeoutMs ?? 6 * 60000;
  let timer;
  try {
    await server.start();
    await host.openPlugin('a');
    const files = meta.files ?? ['a'];
    if (files.includes('b')) await host.openPlugin('b');
    const target = {
      file: host.file('a').name,
      room: await host.panel('a').room,
      ...(files.includes('b') ? { fileB: host.file('b').name, roomB: await host.panel('b').room } : {}),
    };
    const work = async () => {
      if (meta.setup) {
        const s = await load('setup');
        const sctx = makeCtx({ id: `${id}.setup`, outDir, mode: 'fake', server, target, host, fixtures });
        sctx.meta(s.meta ?? {});
        await sctx.gate();
        await s.default(sctx);
        const sr = await sctx.finish();
        if (sr.status !== 'pass') throw new Error(`setup did not pass: ${sr.summary}`);
      }
      const ctx = makeCtx({ id, outDir, mode: 'fake', server, target, host, fixtures });
      ctx.meta(meta);
      try {
        if (meta.gate !== false) await ctx.gate();
        await mod.default(ctx);
        return await ctx.finish();
      } catch (e) {
        return await ctx.finish(e);
      }
    };
    rec = await Promise.race([work(), new Promise((_, rej) => (timer = setTimeout(() => rej(new Error(`timed out after ${deadline} ms`)), deadline)))]);
  } catch (e) {
    rec = { id, status: 'error', summary: '', error: String(e?.stack ?? e) };
    fs.writeFileSync(path.join(outDir, `${id}.json`), JSON.stringify({ ...(fs.existsSync(path.join(outDir, `${id}.json`)) ? JSON.parse(fs.readFileSync(path.join(outDir, `${id}.json`), 'utf8')) : {}), ...rec }, null, 2));
    console.log(`${id}: error — ${rec.error.split('\n')[0]}`);
  } finally {
    clearTimeout(timer);
    await host.close().catch(() => {});
    await server.stop().catch(() => {});
    fs.rmSync(stateDir, { recursive: true, force: true });
    logFile.end();
  }
  return { id, title: meta.title ?? '', status: rec.status, summary: rec.summary, error: rec.error?.split('\n')[0], ms: undefined };
}

const picked = [];
for (const id of only.length ? only : driverIds) {
  if (!driverIds.includes(id)) {
    console.error(`no driver drivers/${id}.mjs`);
    process.exit(2);
  }
  const meta = (await load(id)).meta ?? {};
  if (!only.length && (meta.fake === false || (tier === 'fast' && meta.slow))) continue;
  picked.push(id);
}

const t0 = Date.now();
const results = [];
for (const id of picked) {
  const s = Date.now();
  const r = await runItem(id);
  r.ms = Date.now() - s;
  results.push(r);
}
const bad = results.filter((r) => ['fail', 'error', 'blocked', 'no-checks'].includes(r.status));
fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify({ tier, at: new Date().toISOString(), ms: Date.now() - t0, results }, null, 2));
console.log('\nitem       status          summary');
for (const r of results) console.log(`${r.id.padEnd(10)} ${String(r.status).padEnd(15)} ${r.summary ?? ''}${r.error ? ` — ${r.error}` : ''}`);
console.log(`\n${results.length - bad.length}/${results.length} without failures in ${Math.round((Date.now() - t0) / 1000)} s`);
process.exit(bad.length ? 1 : 0);
