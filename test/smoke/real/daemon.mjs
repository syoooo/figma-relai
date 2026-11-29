// The same drivers against Figma. One MCP server runs over stdio for the whole session
// (its embedded relay on 9055, where the plugin dials), so the plugin pairs once.
// `node run.mjs <ids>` drops requests into <work>/queue/; each names a driver in
// ../drivers/, which runs with a real-mode ctx and writes <work>/out/<id>.json. A step
// that needs the designer writes <work>/out/<id>.pause.json and waits for
// <work>/go/<id> (written by `node run.mjs go ...`). No AI runs here.
//
// Usage: node test/smoke/real/daemon.mjs --file "<exact Figma file name>" [--room <room>]
//          [--file-b "<name>" --room-b <room>] [--port <n>] [--state <dir>] [--work <dir>]
// --state defaults to a fresh temporary directory, so ~/.figma-relai is never touched.
// --work (default test/smoke/real/work) holds queue/, go/, out/ and fixtures.json.
// Stop: node run.mjs stop (or create the file <work>/stop).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { makeCtx, ManualStep } from '../lib/ctx.mjs';
import { makeServer } from '../lib/mcp.mjs';

const D = path.dirname(new URL(import.meta.url).pathname);
const argv = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : dflt;
};
const target = { file: opt('file'), room: opt('room'), fileB: opt('file-b'), roomB: opt('room-b') };
const port = opt('port');
const stateDir = opt('state') ?? fs.mkdtempSync(path.join(os.tmpdir(), 'relai-smoke-real-'));
const W = path.resolve(opt('work', path.join(D, 'work')));
if (!target.file) {
  console.error('--file "<exact Figma file name>" is required: every call carries it as expect_file.');
  process.exit(2);
}

for (const d of ['queue', 'out', 'go']) fs.mkdirSync(path.join(W, d), { recursive: true });
fs.rmSync(path.join(W, 'stop'), { force: true });
const log = fs.createWriteStream(path.join(W, 'server.log'), { flags: 'a' });
const server = makeServer({ port, stateDir, name: 'relai-smoke-real', onLog: (t) => log.write(`${new Date().toISOString()} ${t}`) });
const info = await server.start();
console.log(`server up: ${info?.name} ${info?.version} pid=${server.pid}`);
fs.writeFileSync(path.join(W, 'daemon.json'), JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString(), serverInfo: info, target, port: port ?? 9055, stateDir }, null, 2));
console.log('ready');

const fxFile = path.join(W, 'fixtures.json');
const fixtures = {
  get() {
    try {
      return JSON.parse(fs.readFileSync(fxFile, 'utf8'));
    } catch {
      return {};
    }
  },
  save(patch) {
    fs.writeFileSync(fxFile, JSON.stringify({ ...fixtures.get(), ...patch }, null, 2));
  },
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const asker = (id) => async (kind, message) => {
  const pauseFile = path.join(W, 'out', `${id}.pause.json`);
  const goFile = path.join(W, 'go', id);
  fs.rmSync(goFile, { force: true });
  fs.writeFileSync(pauseFile, JSON.stringify({ kind, message, at: new Date().toISOString() }, null, 2));
  console.log(`${kind.toUpperCase()} ${id}: ${message}`);
  while (!fs.existsSync(goFile)) await sleep(400);
  let v = {};
  try {
    v = JSON.parse(fs.readFileSync(goFile, 'utf8') || '{}');
  } catch {}
  fs.rmSync(goFile, { force: true });
  fs.rmSync(pauseFile, { force: true });
  return v;
};

for (;;) {
  if (fs.existsSync(path.join(W, 'stop'))) break;
  const next = fs.readdirSync(path.join(W, 'queue')).filter((f) => f.endsWith('.json')).sort()[0];
  if (!next) {
    await sleep(300);
    continue;
  }
  const reqFile = path.join(W, 'queue', next);
  const req = JSON.parse(fs.readFileSync(reqFile, 'utf8'));
  fs.rmSync(reqFile);
  const file = path.join(D, '..', 'drivers', `${req.id}.mjs`);
  const ctx = makeCtx({ id: req.id, outDir: path.join(W, 'out'), mode: 'real', server, target, ask: asker(req.id), fixtures, opts: req.opts ?? {} });
  try {
    if (!fs.existsSync(file)) throw new Error(`no driver drivers/${req.id}.mjs`);
    const mod = await import(`${pathToFileURL(file)}?t=${Date.now()}`);
    ctx.meta(mod.meta ?? {});
    if (mod.meta?.gate !== false) await ctx.gate();
    await mod.default(ctx);
    await ctx.finish();
  } catch (e) {
    await ctx.finish(e instanceof ManualStep ? new Error(e.message) : e);
  }
  fs.writeFileSync(path.join(W, 'out', `${req.id}.json.done`), '');
  if (!server.client) await server.start(); // a driver that stopped the server leaves it running again
}
await server.stop();
fs.rmSync(path.join(W, 'daemon.json'), { force: true });
process.exit(0);
