// 121 (0.8.3). The panel opened last keeps the room when the relay comes back: with the MCP
// server down, the plugin is opened a second time in the same file; when the server starts,
// both panels dial in, the first one last, and the first panel says it was taken over while
// commands run in the second one only.
import { PluginRun } from '../host/plugin.mjs';

export const meta = { title: '121 the panel opened last keeps the room after a restart' };

export default async function (ctx) {
  let second;
  await ctx.stopServer();
  try {
    const { Panel } = await import('../host/index.mjs');
    await ctx.pause('With the MCP server stopped, open the plugin a second time in the same file. Go.', async (host) => {
      second = new PluginRun({ file: host.file('a'), machine: host.machine, repo: host.repo, relayPort: host.relayPort, log: (l) => host.log(`[a2] ${l}`), label: 'a2' });
      await second.start();
      // The order that matters is the first panel dialing in last: hold its redial
      // timer until the second panel is on the relay, then let it fire
      await host.panel('a').do(() => {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
        return true;
      });
    });
    await ctx.startServer();
    let firstTakenOver = false;
    await ctx.look('The first panel says another panel is connected; the second is connected.', async (host) => {
      const p2 = new Panel(second);
      await p2.waitFor(() => relayUp === true, { timeout: 20000, label: 'second panel on the relay' });
      await host.panel('a').do(() => {
        connect();
        return true;
      });
      firstTakenOver = await host
        .panel('a')
        .waitFor(() => document.getElementById('supersededHint').style.display === 'block', { timeout: 20000, label: 'first panel taken over' })
        .then(() => true, () => false);
      return { ok: firstTakenOver, detail: { firstTakenOver } };
    });
    const r = await ctx.call('create_node', { type: 'rectangle', x: 47200, y: 0, width: 20, height: 20, name: 'relai-smoke-121' }, { note: 'one create_node' });
    ctx.check('the write applies', r.outcome === 'applied', { code: r.code, text: r.text.slice(0, 200) });
    const c = await ctx.script('return figma.currentPage.findAll((n) => n.name === "relai-smoke-121").map((n) => n.id);', { note: 'how many were made' });
    const ids = c.json?.result ?? [];
    ctx.check('exactly one rectangle was made', ids.length === 1, ids);
    if (ids.length) await ctx.call('edit_structure', { operation: 'delete', nodeIds: ids }, { note: 'cleanup' });
  } finally {
    await second?.close();
  }
}
