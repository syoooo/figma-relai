// 74 (0.8.0). join_room reports what it found: a room with a plugin names the file; with
// the relay unreachable the error reads "Error: …" and carries isError. (A room with no
// plugin is in offline.mjs.)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeServer } from '../lib/mcp.mjs';

export const meta = { title: '74 join_room reports what it found' };

export default async function (ctx) {
  const j = await ctx.call('join_room', { room: ctx.target.room }, { target: false, note: 'join the room with the plugin' });
  ctx.check('names the file, and the receipt carries it', !j.isError && j.text.includes(`"${ctx.target.file}"`) && j.meta?.target?.file === ctx.target.file, { text: j.text.slice(0, 200), target: j.meta?.target });

  // A second server whose relay port is held by something that is not a relay
  const blocker = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: () => new Response('not a relay', { status: 404 }) });
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'relai-smoke-74-'));
  const other = makeServer({ port: blocker.port, stateDir, env: { FIGMA_TOKEN: '' } });
  try {
    await other.start();
    const t0 = Date.now();
    let res;
    try {
      res = await other.client.callTool({ name: 'join_room', arguments: { room: ctx.target.room } }, undefined, { timeout: 60000 });
    } catch (e) {
      res = { thrown: String(e?.message ?? e) };
    }
    const r = ctx.norm(res, Date.now() - t0);
    ctx.note('relay unreachable', { ms: r.ms, text: r.text.slice(0, 300), isError: r.isError });
    ctx.check('relay unreachable: isError and "Error: …"', r.isError && /^Error: /.test(r.text), { ms: r.ms, text: r.text.slice(0, 300) });
  } finally {
    await other.stop();
    blocker.stop(true);
    fs.rmSync(stateDir, { recursive: true, force: true });
  }
}
