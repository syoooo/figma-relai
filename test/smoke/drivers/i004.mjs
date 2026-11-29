// 4. Relay handover: two MCP clients; kill the one that started first (it hosts the relay)
// and within a few seconds the other takes over; the panel's relay lamp goes to retrying and
// back to connected, and commands work again.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeServer } from '../lib/mcp.mjs';

export const meta = { title: '4 relay handover between two clients', needs: ['a second MCP client', 'nothing else on port 9055'] };

export default async function (ctx) {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'relai-smoke-4-'));
  const other = makeServer({ port: ctx.host?.relayPort, stateDir, name: 'relai-smoke-4', env: { FIGMA_TOKEN: '' } });
  const call = async (tool, args, note) => {
    const t0 = Date.now();
    let res;
    try {
      res = await other.client.callTool({ name: tool, arguments: { room: ctx.target.room, expect_file: ctx.target.file, ...args } }, undefined, { timeout: 60000 });
    } catch (e) {
      res = { thrown: String(e?.message ?? e) };
    }
    const r = ctx.norm(res, Date.now() - t0);
    ctx.note(note, { ms: r.ms, code: r.code, outcome: r.outcome, text: r.text.slice(0, 300) });
    return r;
  };
  try {
    await ctx.pause('Start a second MCP client (it joins the relay the first one hosts). Go.', () => {});
    await other.start();
    const warm = await call('get_document_overview', {}, 'second client before the handover');
    ctx.check('the second client works through the first one’s relay', !warm.isError, warm.code);
    await ctx.pause('Watch the panel’s RELAY lamp, then kill the first MCP client (the one that started first). Go once it is gone.', async (host) =>
      host.panel().do(() => {
        const lamp = document.querySelector('#relayVal .lamp');
        window.__smoke4 = [lamp.className];
        new MutationObserver(() => window.__smoke4.push(lamp.className)).observe(lamp, { attributes: true, attributeFilter: ['class'] });
        return true;
      })
    );
    await ctx.stopServer();
    const killedAt = Date.now();
    let back = null;
    for (let i = 0; i < 20 && !back; i++) {
      await ctx.sleep(500);
      const r = await call('get_document_overview', {}, `second client after the kill, try ${i + 1}`);
      if (!r.isError) back = { ...r, after: Date.now() - killedAt };
    }
    ctx.check('within a few seconds the second client’s commands work again', !!back && back.after < 10000, { after: back?.after });
    ctx.note('takeoverMs', back?.after);
    await ctx.look('The RELAY lamp flipped to retrying and came back to connected.', async (host) => {
      const p = host.panel();
      await p.waitFor(() => relayUp === true, { timeout: 15000, label: 'relay up again' });
      const seen = await p.do(() => window.__smoke4);
      const dropped = seen.findIndex((c) => !/\bon\b/.test(c));
      return { ok: dropped > 0 && /\bon\b/.test(seen.at(-1)), detail: seen };
    });
    const w = await call('create_node', { type: 'rectangle', x: 50200, y: 0, width: 10, height: 10, name: 'relai-smoke-4' }, 'a write after the handover');
    ctx.check('a write after the handover applies', w.outcome === 'applied', { code: w.code });
    if (w.json?.id) await call('edit_structure', { operation: 'delete', nodeIds: [w.json.id] }, 'cleanup');
  } finally {
    await other.stop();
    fs.rmSync(stateDir, { recursive: true, force: true });
    await ctx.startServer().catch(() => {});
  }
}
