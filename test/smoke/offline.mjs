// What can be checked without a plugin: start-up, the tool list, argument checks, the
// errors with no plugin (including the waits), the relay's Origin check and an
// unresponsive relay. Runs its own servers on a side port with throwaway state, so port
// 9055 and the real state dir are untouched. Writes <out>/offline.json; exit 0 when all pass.
// Usage: node test/smoke/offline.mjs [--out <dir>]   (bun works too; OFFLINE_PORT picks the port)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { norm } from './lib/ctx.mjs';
import { REPO, SERVER_VERSION as VERSION, WS, nodeBin } from './lib/mcp.mjs';

const D = path.dirname(new URL(import.meta.url).pathname);
const SDK = `${REPO}/packages/mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client`;
const { Client } = await import(`${SDK}/index.js`);
const { StdioClientTransport } = await import(`${SDK}/stdio.js`);
const outArg = process.argv.indexOf('--out');
const outDir = path.resolve(outArg >= 0 ? process.argv[outArg + 1] : path.join(D, 'out'));
const PORT = Number(process.env.OFFLINE_PORT || 19481);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail) => {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 260)}`}`);
};
const states = [];

async function server(label) {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), `relai-offline-${label}-`));
  states.push(stateDir);
  const transport = new StdioClientTransport({
    command: nodeBin(),
    args: [`${REPO}/packages/mcp-server/dist/index.js`, `--port=${PORT}`],
    env: { ...process.env, FIGMA_RELAI_STATE_DIR: stateDir, FIGMA_TOKEN: '' },
    stderr: 'pipe',
  });
  let stderr = '';
  transport.stderr?.on('data', (d) => (stderr += d));
  const client = new Client({ name: `offline-${label}`, version: '0' });
  await client.connect(transport);
  const call = async (name, args = {}, timeout = 60000) => {
    const t0 = Date.now();
    let res;
    try {
      res = await client.callTool({ name, arguments: args }, undefined, { timeout });
    } catch (e) {
      res = { thrown: String(e?.message ?? e) };
    }
    return norm(res, Date.now() - t0);
  };
  return { client, transport, call, stderr: () => stderr };
}
const wsTry = (origin) =>
  new Promise((res) => {
    const ws = new WS(`ws://127.0.0.1:${PORT}`, origin === undefined ? {} : { origin });
    ws.on('open', () => {
      ws.close();
      res('open');
    });
    ws.on('unexpected-response', (_q, r) => res(`http ${r.statusCode}`));
    ws.on('error', (e) => res(`error ${e.message}`));
  });

const a = await server('a');
let b;
try {
  const info = a.client.getServerVersion();
  check(`server reports version ${VERSION}`, info?.version === VERSION, info);
  check('instructions describe targeting a file', /TARGETING A FILE/.test(a.client.getInstructions() ?? ''));
  const { tools } = await a.client.listTools();
  check('33 tools listed', tools.length === 33, tools.length);
  const noTarget = tools.filter((t) => !['join_room', 'get_events'].includes(t.name) && !(t.inputSchema.properties?.room && t.inputSchema.properties?.expect_file)).map((t) => t.name);
  check('every plugin tool takes room and expect_file', noTarget.length === 0, noTarget);
  const kit = tools.find((t) => t.name === 'manage_rulesets')?.description ?? '';
  check('109: manage_rulesets names ルールセット and 规则集, and the KITS window', kit.includes('ルールセット') && kit.includes('规则集') && /KITS window/.test(kit));
  check('109: no "call it a kit", no KIT row', !/call it a kit/i.test(kit) && !/KIT row/.test(kit));
  const docRoom = tools.find((t) => t.name === 'create_node')?.inputSchema.properties.room.description ?? '';
  check('105: the room parameter says it waits up to 10 seconds', /Waits up to 10 seconds/.test(docRoom), docRoom);

  // Argument checks happen before anything is sent
  for (const [label, tool, args] of [
    ['execute_figma without code', 'execute_figma', {}],
    ['execute_figma timeoutMs below 1000', 'execute_figma', { code: 'return 1', timeoutMs: 500 }],
    ['create_node with an unknown type', 'create_node', { type: 'hexagon' }],
    ['batch_execute with commands not an array', 'batch_execute', { commands: 'x' }],
    ['create_node with a colour channel above 1', 'create_node', { type: 'rectangle', fillColor: { r: 2, g: 0, b: 0 } }],
  ]) {
    const r = await a.call(tool, args);
    check(`invalid arguments refused: ${label}`, r.isError && r.ms < 3000 && !/plugin/i.test(r.text.slice(0, 40)), { ms: r.ms, code: r.code, text: (r.text || r.thrown || '').slice(0, 160) });
  }

  await sleep(800);
  // No plugin anywhere
  const n = await a.call('get_document_overview');
  check('no plugin: plugin_absent, not_applied, isError, with a [relai] line', n.isError && n.code === 'plugin_absent' && n.outcome === 'not_applied' && n.receipts.length === 1, { ms: n.ms, code: n.code, text: n.text.slice(0, 160) });
  check('no plugin ever seen: it does not wait 30 s', n.ms < 10000, n.ms);
  const ev = await a.call('get_events', { scope: 'agent' });
  check('get_events works with no plugin', !ev.isError, ev.text.slice(0, 120));
  const list = await a.call('join_room');
  check('join_room list with no plugin says none is connected', /No Figma plugin is connected/.test(list.text), list.text.slice(0, 160));

  // 105: a room the relay does not have fails at once and is not joined
  const w = await a.call('get_selection_context', { room: 'relai-smoke-no-such-room' });
  check('105: a mistyped room fails at once with plugin_absent', w.code === 'plugin_absent' && w.ms < 3000 && /No Figma plugin is in room relai-smoke-no-such-room/.test(w.text), { ms: w.ms, text: w.text.slice(0, 200) });
  const list2 = await a.call('join_room');
  check('105: the mistyped room was not joined', !list2.text.includes('relai-smoke-no-such-room'), list2.text.slice(0, 200));

  // Origin check on the embedded relay
  check('relay: no Origin accepted', (await wsTry(undefined)) === 'open');
  check('relay: Origin "null" accepted', (await wsTry('null')) === 'open');
  const web = await wsTry('http://localhost:3000');
  check('relay: a web page Origin is refused 403', web === 'http 403', web);
  check('relay: the refusal is logged', /refused a connection from origin/.test(a.stderr()));

  // 104 / wild2 W3: a room chosen with join_room is waited for
  const j = await a.call('join_room', { room: 'relai-smoke-empty' });
  check('join_room to a room with no plugin says no plugin is there yet', /no plugin is there yet/.test(j.text), j.text.slice(0, 200));
  const after = await a.call('get_document_overview', {}, 60000);
  check('104: after join_room, a call waits about 30 s, then plugin_absent', after.code === 'plugin_absent' && after.ms > 25000 && after.ms < 40000, { ms: after.ms, code: after.code, text: after.text.slice(0, 200) });

  // 76: a second server joins the relay a hosts; a is paused
  b = await server('b');
  await sleep(1000);
  process.kill(a.transport.pid, 'SIGSTOP');
  const jb = await b.call('join_room', {}, 30000);
  process.kill(a.transport.pid, 'SIGCONT');
  check('paused relay: join_room list reports relay_unresponsive', jb.isError && jb.code === 'relay_unresponsive', { ms: jb.ms, code: jb.code, text: jb.text.slice(0, 160) });
} catch (e) {
  check('offline run reached the end', false, String(e?.stack ?? e));
} finally {
  try {
    process.kill(a.transport.pid, 'SIGCONT');
  } catch {}
  await a.client.close().catch(() => {});
  if (b) await b.client.close().catch(() => {});
  await sleep(300);
  for (const s of states) fs.rmSync(s, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'offline.json'), JSON.stringify({ version: VERSION, node: process.version, at: new Date().toISOString(), results }, null, 2));
  const bad = results.filter((r) => !r.ok).length;
  console.log(`offline: ${results.length - bad}/${results.length} pass`);
  process.exit(bad ? 1 : 0);
}
