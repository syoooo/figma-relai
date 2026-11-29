// 75 (0.8.0). The process hosting the relay exits while another MCP client has a call in
// flight: that call is link_dropped / unknown with the close code and the takeover
// note, and a few seconds later the other client hosts the relay and its next call,
// with a room, works.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeServer } from '../lib/mcp.mjs';

export const meta = { title: '75 the relay host exits mid-call', needs: ['nothing else on port 9055'] };

export default async function (ctx) {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'relai-smoke-75-'));
  const other = makeServer({ port: ctx.host?.relayPort, stateDir, name: 'relai-smoke-75', env: { FIGMA_TOKEN: '' } });
  const call = async (tool, args, note) => {
    const t0 = Date.now();
    let res;
    try {
      res = await other.client.callTool({ name: tool, arguments: { room: ctx.target.room, expect_file: ctx.target.file, ...args } }, undefined, { timeout: 120000 });
    } catch (e) {
      res = { thrown: String(e?.message ?? e) };
    }
    const r = ctx.norm(res, Date.now() - t0);
    ctx.note(note, { ms: r.ms, code: r.code, outcome: r.outcome, text: r.text.slice(0, 400) });
    return r;
  };
  try {
    await ctx.pause('Check that no other Relai session holds 9055 (this daemon must host the relay). Go.', () => {});
    await other.start();
    const warm = await call('get_document_overview', {}, 'second client reads');
    ctx.check('the second client reaches the plugin through the hosted relay', !warm.isError, warm.code);
    const inflight = call('execute_figma', { code: 'for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 1000)); return "done";', description: 'relai-smoke 75', timeoutMs: 60000 }, 'in flight when the host exits');
    await ctx.sleep(2000);
    await ctx.stopServer();
    const stoppedAt = Date.now();
    const r = await inflight;
    ctx.check('link_dropped / unknown', r.code === 'link_dropped' && r.outcome === 'unknown', { code: r.code, outcome: r.outcome });
    ctx.check('names the close code and the takeover in about 2 seconds', /close code \d+/.test(r.text) && /takes over hosting in about 2 seconds/.test(r.text), r.text.slice(0, 400));
    await ctx.sleep(Math.max(0, stoppedAt + 3000 - Date.now()));
    const next = await call('create_node', { type: 'rectangle', x: 46300, y: 0, width: 20, height: 20, name: 'relai-smoke-75' }, 'next call 3 s later, with room');
    ctx.check('3 s later the next call (room named) applies', next.outcome === 'applied', { code: next.code, ms: next.ms });
    const id = next.json?.id;
    if (id) await call('edit_structure', { operation: 'delete', nodeIds: [id] }, 'cleanup');
  } finally {
    await other.stop();
    fs.rmSync(stateDir, { recursive: true, force: true });
    await ctx.startServer().catch(() => {});
  }
}
