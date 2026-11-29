// The drivers against Figma in one go, for what only Figma itself can answer: the items
// a fake host cannot model (meta.fake false), then every driver that needs nobody at the
// panel, so a change in Figma's own behaviour shows up. Open the scratch file and run the
// plugin, then start this; it asks for a step four times (close and reopen the plugin,
// open file B and a branch, quit and relaunch Figma, hide the window) and sees for itself
// when each is done. Everything else runs without anyone. Results go to one folder.
//
//   node test/smoke/real/unattended.mjs --file "<exact file name>" --room <room>
//        [--file-b "<name>"] [--branch "<branch name>"] [--only i016,i020] [--skip i103]
//        [--no-auto] [--keep] [--port <n>] [--state <dir>] [--work <dir>]
//   bun test/smoke/real/unattended.mjs --dry-run   the same run against the fake host
//
// --file-b and --branch are for items 41 and 50 (the branch is the name the plugin shows
// in that branch). FIGMA_TOKEN in the environment enables item 50's comments half.
// --no-auto leaves out the drivers that need nobody (only the Figma-only items run).
// --keep leaves what item 58 made, to look at in Dev Mode. Results: <work>/unattended-
// <time>/ (<id>.json for each item, summary.txt, summary.json, server.log). Exit 1 when
// an item fails or errors.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { pathToFileURL } from 'node:url';
import { makeCtx, ManualStep } from '../lib/ctx.mjs';
import { makeServer, REPO } from '../lib/mcp.mjs';
import { waitRoom } from '../lib/figma.mjs';

const D = path.dirname(new URL(import.meta.url).pathname);
const DRIVERS = path.join(D, '..', 'drivers');
// Nobody is at the Mac for most of the run, so it may sleep mid-item; on wake every timer
// fires at once and an item fails on minutes it never ran. caffeinate ends with this
// process; -s also holds a wake that the system started on its own.
if (process.platform === 'darwin') spawn('caffeinate', ['-i', '-s', '-w', String(process.pid)], { stdio: 'ignore' }).unref();
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const opt = (name, dflt) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : dflt;
};
const list = (name) => (opt(name) ?? '').split(',').filter(Boolean);
const dry = flag('dry-run');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Figma-only items in the order a person is around for: the four steps first, the idle
// item (which ends with hiding the window) last
const ASKS_FIRST = ['i045', 'i041', 'i050', 'i003'];
const FIGMA_ONLY = ['i016', 'i020', 'i054', 'i058', 'i078', 'i114'];
const LAST = ['i103'];

const W = path.resolve(opt('work', path.join(D, 'work')));
const outDir = path.join(W, `unattended-${new Date().toISOString().replace(/[:.]/g, '-')}`);
fs.mkdirSync(outDir, { recursive: true });
const logStream = fs.createWriteStream(path.join(outDir, 'server.log'), { flags: 'a' });
const onLog = (t) => logStream.write(`${new Date().toISOString()} ${t}`);

// ── the host: Figma, or the fake one for a dry run ────────────────────────────────
let host, port, target;
const fake = { running: true, windows: [1] };
if (dry) {
  if (!process.versions.bun) {
    console.error('--dry-run drives the fake host with Bun.WebView: run it with bun');
    process.exit(2);
  }
  const { FakeHost } = await import('../host/index.mjs');
  port = await new Promise((res) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });
  host = new FakeHost({ repo: REPO, relayPort: port, log: (l) => onLog(`host: ${l}\n`) });
} else {
  port = Number(opt('port', 9055));
  target = { file: opt('file'), room: opt('room'), fileB: opt('file-b'), branch: opt('branch') };
  if (!target.file || !target.room) {
    console.error('--file "<exact Figma file name>" and --room <room> are required (the room is the connection name in the panel).');
    process.exit(2);
  }
}
const stateDir = opt('state') ?? fs.mkdtempSync(path.join(os.tmpdir(), 'relai-smoke-unattended-'));
const server = makeServer({ port: dry || port !== 9055 ? port : undefined, stateDir, name: 'relai-smoke-unattended', env: dry ? { FIGMA_TOKEN: '' } : {}, onLog });
const info = await server.start();
console.log(`server ${info?.name} ${info?.version}, relay port ${port}`);
if (dry) {
  await host.openPlugin('a');
  target = { file: host.file('a').name, room: await host.panel('a').room, fileB: host.file('b').name };
}

// ── what a person is asked, and how the run sees it done ──────────────────────────
const bell = () => process.stdout.write('\x07');
const banner = (lines) => console.log(`\n${'='.repeat(72)}\n${lines.join('\n')}\n${'='.repeat(72)}`);
let lineWaiter = null;
if (process.stdin.isTTY) readline.createInterface({ input: process.stdin }).on('line', () => lineWaiter?.());
/** Enter in this terminal, or a file named go in the results folder. */
async function waitGo() {
  const go = path.join(outDir, 'go');
  let entered = false;
  lineWaiter = () => (entered = true);
  while (!entered && !fs.existsSync(go)) await sleep(400);
  lineWaiter = null;
  fs.rmSync(go, { force: true });
}
const acts = {
  'reopen-plugin': async () => {
    await host.closePlugin('a');
    await sleep(4000); // as long as a person takes, so the run sees the plugin gone
    await host.openPlugin('a');
  },
  'restart-figma': async () => {
    await host.closePlugin('a');
    await host.closePlugin('b');
    fake.running = false;
    await sleep(4000);
    fake.running = true;
    await host.openPlugin('a');
  },
  'open-more': () => host.openPlugin('b'),
  'hide-window': () => void (fake.windows = []),
  leave: () => {},
};
async function tell(act, message) {
  fs.writeFileSync(path.join(outDir, 'PROMPT.txt'), `${message}\n`);
  if (dry) {
    console.log(`[dry run] ${act}: ${message}`);
    setTimeout(() => acts[act]?.().catch((e) => console.log(`[dry run] ${act} failed: ${e.message}`)), 500);
    return;
  }
  bell();
  banner([`YOUR TURN (${act})`, message]);
}
// A driver's own ctx.pause (setup's no-go page): done already in a prepared file, else asked
const already = {
  setup: async (ctx) => {
    const g = await ctx.guards();
    return !!g.json?.pages?.some((p) => p.name === 'relai-smoke-fenced' && p.guarded === true);
  },
};
const asker = (id, ctxRef) => async (kind, message) => {
  if (kind === 'look') throw new Error(`a look needs a person, and this run has none: ${message}`);
  if (already[id] && (await already[id](ctxRef.ctx))) return {};
  bell();
  banner([`YOUR TURN (${id})`, message, 'Press Enter here when done.']);
  await waitGo();
  return {};
};

// ── which drivers ─────────────────────────────────────────────────────────────────
const load = (id) => import(`${pathToFileURL(path.join(DRIVERS, `${id}.mjs`)).href}`);
const ids = fs.readdirSync(DRIVERS).filter((f) => f.endsWith('.mjs')).map((f) => f.replace(/\.mjs$/, '')).sort();
// Needs nobody: no designer step in its source, runs on one file, and is not Figma-only
const DESIGNER = /\bctx\.(pause|arm|look)\(|lib\/designer\.mjs/;
const auto = [];
if (!flag('no-auto')) {
  for (const id of ids) {
    if (['setup', 'teardown', 'plumbing'].includes(id) || [...ASKS_FIRST, ...FIGMA_ONLY, ...LAST].includes(id)) continue;
    const meta = (await load(id)).meta ?? {};
    const src = fs.readFileSync(path.join(DRIVERS, `${id}.mjs`), 'utf8');
    if (meta.fake === false || meta.files?.includes('b') || DESIGNER.test(src)) continue;
    if (/\bBun\./.test(src) && !process.versions.bun) {
      console.log(`${id} needs Bun: run this with bun to include it`);
      continue;
    }
    auto.push(id);
  }
}
const only = list('only');
const skip = new Set(list('skip'));
let picked = [...ASKS_FIRST, ...FIGMA_ONLY, ...auto, ...LAST].filter((id) => (only.length ? only.includes(id) : true) && !skip.has(id));
const needsSetup = [];
for (const id of picked) if ((await load(id)).meta?.setup) needsSetup.push(id);
if (needsSetup.length) picked = ['setup', ...picked];
console.log(`items: ${picked.join(' ')}`);

// ── run ───────────────────────────────────────────────────────────────────────────
let fx = {};
const fixtures = { get: () => fx, save: (p) => void (fx = { ...fx, ...p }) };
const opts = {
  tell,
  outDir,
  port,
  keep: flag('keep'),
  ...(dry ? { idleMinutes: 0.05, figmaRunning: () => fake.running, figmaWindows: () => fake.windows } : {}),
};
// Before anything: the plugin is on the relay, it is the named file, and a script runs
// without a card (code execution on, the dial at RISK or OPEN). If a card shows, the dial
// is above RISK: Deny it, set RISK, start again.
{
  const pre = makeCtx({ id: 'preflight', outDir, mode: 'real', server, target, host, ask: asker('preflight', {}), fixtures, opts });
  let why;
  if (!(await waitRoom(pre, target.room, true, 60000))) why = `no plugin on room ${target.room}: run the plugin in "${target.file}" (the room is the connection name in its panel)`;
  else {
    await pre.gate().catch((e) => (why = e.message));
    if (!why) {
      console.log('preflight: a one-line script (an approval card here means the dial is above RISK: Deny it, set RISK, start again)');
      const r = await pre.script('return "ok";', { note: 'a script runs without asking' });
      if (r.outcome !== 'applied') why = `a script did not run (${r.code ?? r.thrown}): turn code execution on and set the dial to RISK. ${r.text.slice(0, 200)}`;
    }
  }
  await pre.finish(why ? new Error(why) : undefined);
  if (why) {
    console.error(`preflight: ${why}`);
    await server.stop();
    if (dry) await host.close();
    process.exit(2);
  }
}
const results = [];
const t0 = Date.now();
let setupFailed = false;
for (const id of picked) {
  const mod = await load(id);
  const meta = mod.meta ?? {};
  if (meta.setup && setupFailed) {
    results.push({ id, title: meta.title, status: 'blocked', summary: '', error: 'setup did not pass' });
    continue;
  }
  const ref = {};
  // In a dry run setup's panel steps are done on the fake panel, as in run.mjs
  const mode = dry && id === 'setup' ? 'fake' : 'real';
  const ctx = makeCtx({ id, outDir, mode, server, target, host, ask: asker(id, ref), fixtures, opts });
  ref.ctx = ctx;
  ctx.meta(meta);
  const s = Date.now();
  let rec;
  try {
    // A driver before may have restarted the server: the plugin dials back in a moment
    // later, and a new server fails a call at once for a room it has not seen yet
    if (!(await waitRoom(ctx, target.room, true, 60000))) throw new Error(`gate failed (plugin_absent): the plugin in "${target.file}" is not on the relay (room ${target.room})`);
    if (meta.gate !== false) await ctx.gate();
    await mod.default(ctx);
    rec = await ctx.finish();
  } catch (e) {
    rec = await ctx.finish(e instanceof ManualStep ? new Error(e.message) : e);
  }
  if (!server.client) await server.start(); // a driver that stopped the server leaves it running again
  if (id === 'setup' && rec.status !== 'pass') setupFailed = true;
  results.push({
    id,
    title: meta.title ?? '',
    status: rec.status === 'no-checks' && rec.notes.skipped ? 'skipped' : rec.status,
    summary: rec.summary,
    error: rec.error?.split('\n')[0],
    failed: rec.checks.filter((c) => !c.ok).map((c) => `${c.label}${c.detail ? ` :: ${c.detail.slice(0, 240)}` : ''}`),
    skipped: rec.notes.skipped,
    forAPerson: rec.notes['left for a person'],
    steps: rec.notes['person steps'],
    ms: Date.now() - s,
  });
}
await server.stop();
if (dry) await host.close();
if (!opt('state')) fs.rmSync(stateDir, { recursive: true, force: true });
fs.rmSync(path.join(outDir, 'PROMPT.txt'), { force: true });

// A dry run is about the run itself: the Figma-only items' checks need what the fake host
// does not have (combineAsVariants, a rendered PNG, annotations), so there only an item
// that errored or was blocked counts against it
const figmaOnly = new Set([...ASKS_FIRST, ...FIGMA_ONLY, ...LAST]);
const bad = results.filter((r) => ['error', 'blocked'].includes(r.status) || (['fail', 'no-checks'].includes(r.status) && !(dry && figmaOnly.has(r.id))));
fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify({ dryRun: dry, target, at: new Date().toISOString(), ms: Date.now() - t0, results }, null, 2));
const lines = [`${dry ? 'DRY RUN against the fake host — where the fake has no such API, the Figma-only items fail their checks; that does not count' : `Figma, file "${target.file}"`}, ${new Date().toISOString()}`, ''];
for (const r of results) {
  lines.push(`${r.id.padEnd(8)} ${String(r.status).padEnd(14)} ${r.summary ?? ''}${r.error ? ` — ${r.error}` : ''}`);
  for (const f of r.failed ?? []) lines.push(`         FAIL ${f}`);
  if (r.skipped) lines.push(`         skipped: ${r.skipped}`);
  if (r.forAPerson) lines.push(`         for a person: ${r.forAPerson}`);
}
lines.push('', `${results.length - bad.length}/${results.length} without failures in ${Math.round((Date.now() - t0) / 1000)} s`);
fs.writeFileSync(path.join(outDir, 'summary.txt'), `${lines.join('\n')}\n`);
console.log(`\n${lines.join('\n')}\nresults: ${outDir}`);
logStream.end();
process.exit(bad.length ? 1 : 0);
