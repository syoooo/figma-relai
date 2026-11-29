// 30. figma-relai doctor: with Figma open, the relay is ok and the plugin online with the
// file's name; with nothing running, it warns and says what to do. doctor only looks at
// ports 9055-9057, so this item needs them to itself.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { ManualStep } from '../lib/ctx.mjs';
import { makeServer, nodeBin, REPO } from '../lib/mcp.mjs';

export const meta = { title: '30 doctor', needs: ['ports 9055-9057 free (no other Relai running)'] };

const PORTS = [9055, 9056, 9057];
const free = (port) =>
  new Promise((res) => {
    const s = net.createServer();
    s.once('error', () => res(false));
    s.listen(port, '127.0.0.1', () => s.close(() => res(true)));
  });

export default async function (ctx) {
  const busy = [];
  for (const p of PORTS) if (!(await free(p))) busy.push(p);
  if (busy.length) throw new ManualStep(`doctor only probes ports 9055-9057 and ${busy.join(', ')} ${busy.length > 1 ? 'are' : 'is'} in use here; run this item where they are free (CI) or by hand`);
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'relai-smoke-30-'));
  const env = { ...process.env, HOME: home, FIGMA_RELAI_STATE_DIR: path.join(home, '.figma-relai'), FIGMA_TOKEN: '' };
  const doctor = (note) => {
    const r = spawnSync(nodeBin(), [`${REPO}/packages/mcp-server/dist/index.js`, 'doctor', '--json'], { env, encoding: 'utf8', timeout: 30000 });
    let checks = [];
    try {
      checks = JSON.parse(r.stdout);
    } catch {}
    ctx.note(note, { status: r.status, checks });
    return { status: r.status, checks, by: (c) => checks.find((x) => x.check === c) };
  };
  const own = makeServer({ port: 9055, stateDir: env.FIGMA_RELAI_STATE_DIR, name: 'relai-smoke-30', env: { HOME: home, FIGMA_TOKEN: '' } });
  try {
    await ctx.pause('Make sure only this MCP client runs (it hosts the relay on 9055) and the plugin is open. Go.', async (host) => {
      await host.closePlugin();
      await ctx.stopServer();
      await own.start();
      host.relayPort = 9055;
      await host.openPlugin();
    });
    await own.client.callTool({ name: 'get_document_overview', arguments: {} }, undefined, { timeout: 30000 });
    const up = doctor('doctor with the plugin open');
    ctx.check('relay ok', up.by('relay')?.status === 'ok' && /on port 9055/.test(up.by('relay')?.detail ?? ''), up.by('relay'));
    ctx.check('plugin online, with the file name', up.by('plugin')?.status === 'ok' && (up.by('plugin')?.detail ?? '').includes(`"${ctx.target.file}"`), up.by('plugin'));
    await ctx.pause('Close the plugin and quit every MCP client. Go.', async (host) => {
      await host.closePlugin();
      await own.stop();
    });
    const down = doctor('doctor with nothing running');
    ctx.check('with nothing running, doctor warns and exits 1', down.status === 1 && down.by('relay')?.status === 'warn' && /No relay on ports 9055–9057/.test(down.by('relay')?.detail ?? ''), down.by('relay'));
    ctx.check('and says what to do', !!down.by('relay')?.fix && down.by('plugin')?.status === 'warn', { relay: down.by('relay'), plugin: down.by('plugin') });
  } finally {
    await own.stop().catch(() => {});
    fs.rmSync(home, { recursive: true, force: true });
  }
}
