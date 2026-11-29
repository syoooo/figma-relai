// 113 (0.8.3). The plugin open twice in the same file: one create_node makes one node (the
// relay sends a room's commands only to the plugin that joined it last).
import { PluginRun } from '../host/plugin.mjs';

export const meta = { title: '113 two plugins in one file, one node per command' };

export default async function (ctx) {
  let second;
  await ctx.pause('Open the plugin a second time in the same file (a second Figma window on it), and wait until both panels show connected. Go.', async (host) => {
    second = new PluginRun({ file: host.file('a'), machine: host.machine, repo: host.repo, relayPort: host.relayPort, log: (l) => host.log(`[a2] ${l}`), label: 'a2' });
    await second.start();
    const { Panel } = await import('../host/index.mjs');
    const p = new Panel(second);
    await p.waitFor(() => typeof relayUp !== 'undefined' && relayUp === true && !!roomName, { timeout: 20000, label: 'second panel on the relay' });
    const rooms = [await host.panel('a').room, await p.room];
    ctx.note('rooms of the two panels', rooms);
  });
  try {
    const r = await ctx.call('create_node', { type: 'rectangle', x: 45500, y: 0, width: 20, height: 20, name: 'relai-smoke-N3' }, { note: 'one create_node' });
    ctx.check('the write applies', r.outcome === 'applied', { code: r.code, text: r.text.slice(0, 200) });
    const c = await ctx.script('return figma.currentPage.findAll((n) => n.name === "relai-smoke-N3").map((n) => n.id);', { note: 'how many were made' });
    const ids = c.json?.result ?? [];
    ctx.check('exactly one rectangle was made', ids.length === 1, ids);
    if (ids.length) await ctx.call('edit_structure', { operation: 'delete', nodeIds: ids }, { note: 'cleanup' });
  } finally {
    await second?.close();
  }
}
