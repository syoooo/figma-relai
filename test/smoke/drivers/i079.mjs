// 79 (0.8.0). Version mismatch, and item 72's check against an old plugin: the new
// server with a 0.7.11 plugin, and a 0.7.11 server with the new plugin, both read and
// write; the new server refuses a wrong expect_file before it reaches the old plugin;
// an old panel's Stop shows as unknown on the new server; under the old server the new
// plugin still cuts large results below 50,000.
//
// The 0.7.11 build comes from RELAI_SMOKE_OLD (a built tree), or is built once from the
// tag v0.7.11 into test/smoke/out/.v0.7.11 with this checkout's dependencies (its
// bun.lock is the same as 0.7.11's). Fake host only: in Figma, import the 0.7.11 plugin
// and run `npx figma-relai@0.7.11` by hand.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeServer, REPO } from '../lib/mcp.mjs';
import { PluginRun } from '../host/plugin.mjs';
import { feed, stop } from '../lib/designer.mjs';

export const meta = { title: '79 version mismatch (and 72 against a 0.7.11 plugin)', slow: true, timeoutMs: 10 * 60000 };

const TAG = 'v0.7.11';

function oldBuild() {
  if (process.env.RELAI_SMOKE_OLD) return process.env.RELAI_SMOKE_OLD;
  const dir = path.join(REPO, 'test/smoke/out/.v0.7.11');
  const built = ['packages/figma-plugin/code.js', 'packages/figma-plugin/ui.html', 'packages/mcp-server/dist/index.js'].every((f) => fs.existsSync(path.join(dir, f)));
  if (built) return dir;
  try {
    execFileSync('git', ['-C', REPO, 'rev-parse', '--verify', `${TAG}^{commit}`], { stdio: 'pipe' });
  } catch {
    throw new Error(`the tag ${TAG} is not in this checkout: fetch it, or set RELAI_SMOKE_OLD to a built 0.7.11 tree`);
  }
  if (execFileSync('git', ['-C', REPO, 'diff', '--name-only', TAG, 'HEAD', '--', 'bun.lock'], { encoding: 'utf8' }).trim()) {
    throw new Error(`bun.lock differs from ${TAG}: set RELAI_SMOKE_OLD to a 0.7.11 tree built with its own install`);
  }
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  execFileSync('/bin/sh', ['-c', `git -C "${REPO}" archive ${TAG} | tar -x -C "${dir}"`]);
  // The packages' node_modules hold links relative to the root store; the workspace
  // links (@figma-relai/shared) resolve inside the old tree
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(dir, 'node_modules'));
  for (const pkg of fs.readdirSync(path.join(REPO, 'packages'))) {
    const nm = path.join(REPO, 'packages', pkg, 'node_modules');
    if (fs.existsSync(nm) && fs.existsSync(path.join(dir, 'packages', pkg))) execFileSync('cp', ['-R', nm, path.join(dir, 'packages', pkg, 'node_modules')]);
  }
  execFileSync(process.versions.bun ? process.execPath : 'bun', ['run', 'build'], { cwd: dir, stdio: 'pipe' });
  return dir;
}

export default async function (ctx) {
  if (ctx.mode === 'real') throw new Error('item 79 runs in the fake host only; in Figma, follow the checklist by hand');
  const host = ctx.host;
  const old = oldBuild();
  const oldVersion = JSON.parse(fs.readFileSync(path.join(old, 'packages/mcp-server/package.json'), 'utf8')).version;
  ctx.check('the old build is 0.7.11', oldVersion === '0.7.11', oldVersion);

  // ── new server, 0.7.11 plugin ──
  await host.closePlugin('a');
  const run = new PluginRun({ file: host.file('a'), machine: host.machine, repo: old, relayPort: host.relayPort, log: (l) => host.log(`[a old] ${l}`), label: 'a', onNotify: (n) => host.notices.a.push(n) });
  await run.start();
  host.runs.a = run;
  await host.panel('a').waitFor(() => typeof relayUp !== 'undefined' && relayUp === true && !!roomName, { timeout: 20000, label: 'old panel on the relay' });
  const room = await host.panel('a').room;
  const t = { room, expect_file: ctx.target.file };
  const read = await ctx.call('get_document_overview', t, { target: false, note: 'new server, old plugin: read' });
  ctx.check('new server, 0.7.11 plugin: a read applies', read.outcome === 'applied', { code: read.code, text: read.text.slice(0, 200) });
  const write = await ctx.call('create_node', { ...t, type: 'rectangle', x: 46600, y: 0, width: 20, height: 20, name: 'relai-smoke-79' }, { target: false, note: 'new server, old plugin: write' });
  ctx.check('new server, 0.7.11 plugin: a write applies', write.outcome === 'applied' && host.file('a').currentPage.findAll((n) => n.name === 'relai-smoke-79').length === 1, { code: write.code, text: write.text.slice(0, 200) });
  const before = host.file('a').currentPage.children.length;
  const wrong = await ctx.call('create_node', { room, expect_file: 'relai-smoke no such file', type: 'rectangle', x: 46640, y: 0, width: 20, height: 20, name: 'relai-smoke-79-wrong' }, { target: false, note: '72: wrong expect_file against the old plugin' });
  ctx.check('72: the server refuses a wrong expect_file before the 0.7.11 plugin sees it', wrong.code === 'wrong_file' && wrong.outcome === 'not_applied' && host.file('a').currentPage.children.length === before, { code: wrong.code, outcome: wrong.outcome, text: wrong.text.slice(0, 200) });

  await ctx.arm('In the 0.7.11 panel, press Stop about 3 s into the next script.', async (h) => {
    await ctx.sleep(3000);
    await stop(h);
  });
  const st = await ctx.script('for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 1000)); return "done";', { ...t, target: false, note: 'old panel Stop on the new server', timeoutMs: 60000 });
  await ctx.settle();
  ctx.note('old panel Stop', { code: st.code, outcome: st.outcome, ms: st.ms, receipts: st.receipts, row: (await feed(host))[0] });
  ctx.check("an old panel's Stop shows as unknown on the new server", st.outcome === 'unknown', { code: st.code, outcome: st.outcome, text: st.text.slice(0, 200) });
  await run.close();

  // ── 0.7.11 server, new plugin ──
  await ctx.stopServer();
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'relai-smoke-79-'));
  const oldServer = makeServer({ port: host.relayPort, stateDir, entry: path.join(old, 'packages/mcp-server/dist/index.js'), env: { FIGMA_TOKEN: '' }, onLog: (l) => host.log(`old server: ${l.trimEnd()}`) });
  try {
    const info = await oldServer.start();
    ctx.check('the old server says 0.7.11', info?.version === '0.7.11', info);
    await host.openPlugin('a');
    const call = async (name, args, note) => {
      const t0 = Date.now();
      let res;
      try {
        res = await oldServer.client.callTool({ name, arguments: args }, undefined, { timeout: 120000 });
      } catch (e) {
        res = { thrown: String(e?.message ?? e) };
      }
      const r = ctx.norm(res, Date.now() - t0);
      ctx.note(note, { ms: r.ms, isError: r.isError, text: r.text.slice(0, 300), chars: r.totalChars });
      return r;
    };
    let r2;
    for (let i = 0; i < 5; i++) {
      r2 = await call('get_document_overview', {}, 'old server, new plugin: read');
      if (!r2.isError) break;
      await ctx.sleep(2000);
    }
    ctx.check('0.7.11 server, new plugin: a read works', !r2.isError && r2.text.includes(ctx.target.file), r2.text.slice(0, 200));
    const w2 = await call('create_node', { type: 'rectangle', x: 46700, y: 0, width: 20, height: 20, name: 'relai-smoke-79-old-server' }, 'old server, new plugin: write');
    ctx.check('0.7.11 server, new plugin: a write works', !w2.isError && host.file('a').currentPage.findAll((n) => n.name === 'relai-smoke-79-old-server').length === 1, w2.text.slice(0, 200));
    const big = await call('execute_figma', { code: 'return "x".repeat(120000);' }, 'old server, new plugin: 120,000 characters');
    ctx.check('under the old server the new plugin cuts the result below 50,000', !big.isError && big.totalChars < 50000 && /truncated/.test(big.text), { chars: big.totalChars, tail: big.text.slice(-200) });
    await call('execute_figma', { code: 'for (const n of figma.currentPage.findAll((n) => /^relai-smoke-79/.test(n.name))) n.remove(); return true;' }, 'cleanup');
  } finally {
    await oldServer.stop();
    fs.rmSync(stateDir, { recursive: true, force: true });
    await ctx.startServer();
  }
}
