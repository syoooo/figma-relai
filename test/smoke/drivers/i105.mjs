// 105 (0.8.2). A call that passes room waits up to 10 s; a mistyped room fails at once and is not joined.
export const meta = { title: '105 10 s wait with room', needs: ['daemon --room', 'designer: close and reopen the plugin'] };

export default async function (ctx) {
  if (!ctx.target.room) throw new Error('start the daemon with --room <room> for this item');
  // A read that needs no selection: the file in the fake host starts with none
  const ok = await ctx.call('get_document_overview', {}, { note: 'room read' });
  ctx.check('room read applies', !ok.isError, ok.code);
  await ctx.pause(
    'Close the plugin panel. Go, then run the plugin again within 5 s of go.',
    (host) => host.closePlugin(),
    async (host) => {
      await ctx.sleep(3000);
      await host.openPlugin();
    }
  );
  const r = await ctx.call('create_node', { type: 'rectangle', x: 44100, y: 0, width: 20, height: 20, name: 'relai-smoke-105', fillColor: { r: 1, g: 0, b: 0 } }, { note: 'write while the plugin is away' });
  ctx.check('the write waited and applied', r.outcome === 'applied', { code: r.code, ms: r.ms });
  await ctx.pause('Close the plugin panel and leave it closed. Go.', async (host) => {
    await ctx.settle();
    await host.closePlugin();
  });
  const n = await ctx.call('create_node', { type: 'rectangle', x: 44140, y: 0, width: 20, height: 20, name: 'relai-smoke-105b' }, { note: 'write, plugin stays closed' });
  ctx.check('plugin_absent after about 10 s saying it did not come back', n.code === 'plugin_absent' && /within 10 seconds/.test(n.text) && n.ms > 9000 && n.ms < 15000, { code: n.code, ms: n.ms, text: n.text.slice(0, 200) });
  await ctx.pause('Run the plugin again. Go after it shows connected.', (host) => host.openPlugin());
  const before = await ctx.rooms();
  const w = await ctx.call('get_selection_context', { room: 'relai-smoke-no-such-room' }, { target: 'file', note: 'mistyped room' });
  ctx.check('a mistyped room fails at once', w.code === 'plugin_absent' && w.ms < 3000, { code: w.code, ms: w.ms, text: w.text.slice(0, 200) });
  const after = await ctx.rooms();
  ctx.check('the mistyped room was not joined', !after.text.includes('relai-smoke-no-such-room'), { before: before.text.slice(0, 300), after: after.text.slice(0, 300) });
  const id = r.json?.id;
  if (id) await ctx.call('edit_structure', { operation: 'delete', nodeIds: [id] }, { note: 'cleanup' });
}
