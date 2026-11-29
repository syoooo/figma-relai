// 1. Cold start: on fresh machine state the plugin connects and shows a room, and the
// agent's first command pairs on its own, without join_room.
export const meta = { title: '1 cold-start auto-pair', gate: false, needs: ['designer: fresh state (rm -rf ~/.figma-relai), open the plugin'] };

export default async function (ctx) {
  await ctx.pause('Quit the MCP client, remove ~/.figma-relai (fresh machine state), start the client again and open the plugin. Then go.', async (host) => {
    // Every fake run starts on an empty state directory and an empty clientStorage
    ctx.note('clientStorageKeysAtStart', [...host.machine.storage.keys()]);
  });
  await ctx.look('The panel is connected and shows a room name.', async (host) => {
    const p = host.panel();
    const room = await p.room;
    return { ok: (await p.connected) && /^[a-z]+-[a-z]+-[0-9a-f]{8}$/.test(room ?? '') && (await p.text('#connectedRoom'))?.includes(room), detail: { room, shown: await p.text('#connectedRoom') } };
  });
  const r = await ctx.call('get_document_overview', {}, { target: false, note: 'first command, no join_room, no room' });
  ctx.check('it pairs on its own and succeeds', !r.isError && r.outcome === 'applied', { outcome: r.outcome, code: r.code, text: r.text.slice(0, 200) });
  ctx.check('it landed in the open file', r.meta?.target?.file === ctx.target.file, r.meta?.target);
}
