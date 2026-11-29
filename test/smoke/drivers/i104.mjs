// 104 (0.8.2). A call without room waits up to 30 s for a plugin that is between reconnects.
export const meta = { title: '104 30 s wait without room', slow: true, needs: ["only this file's plugin open", 'designer: close and reopen the plugin'] };

export default async function (ctx) {
  const ok = await ctx.call('get_document_overview', {}, { target: 'file', note: 'pair without room' });
  ctx.check('paired without room', !ok.isError, ok.code);
  await ctx.pause(
    'Close the plugin panel (keep the file). Go, then run the plugin again about 15 s after go.',
    (host) => host.closePlugin(),
    async (host) => {
      await ctx.sleep(15000);
      await host.openPlugin();
    }
  );
  const r = await ctx.call('create_node', { type: 'rectangle', x: 44000, y: 0, width: 20, height: 20, name: 'relai-smoke-104' }, { target: 'file', note: 'write while the plugin is away' });
  ctx.check('the write waited and applied', r.outcome === 'applied', { code: r.code, ms: r.ms });
  ctx.check('it waited more than 2.5 s and less than 30 s', r.ms > 2500 && r.ms < 31000, r.ms);
  await ctx.pause('Close the plugin panel again and leave it closed. Go.', async (host) => {
    await ctx.settle();
    await host.closePlugin();
  });
  const n = await ctx.call('create_node', { type: 'rectangle', x: 44040, y: 0, width: 20, height: 20, name: 'relai-smoke-104b' }, { target: 'file', note: 'write with the plugin really closed' });
  ctx.check('plugin_absent after about 30 s, nothing sent', n.code === 'plugin_absent' && n.outcome === 'not_applied' && n.ms > 25000 && n.ms < 40000, { code: n.code, ms: n.ms });
  await ctx.pause('Run the plugin again. Go after it shows connected.', (host) => host.openPlugin());
  const id = r.json?.id;
  if (id) await ctx.call('edit_structure', { operation: 'delete', nodeIds: [id] }, { note: 'cleanup' });
}
