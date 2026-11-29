// 2. Close and reopen the plugin: the same room name comes back and the agent keeps working without re-pairing.
export const meta = { title: '2 room survives a reopen', needs: ['designer: close and reopen the plugin'] };

export default async function (ctx) {
  const first = await ctx.call('get_document_overview', {}, { target: false, note: 'paired call before the reopen' });
  ctx.check('the session is paired', !first.isError, { code: first.code, text: first.text.slice(0, 200) });
  const roomBefore = ctx.target.room;
  await ctx.pause('Close the plugin and run it again in the same file. Then go.', async (host) => {
    await host.closePlugin();
    await host.openPlugin();
  });
  await ctx.look(`The panel shows the same room as before (${roomBefore}).`, async (host) => {
    const room = await host.panel().room;
    return { ok: room === roomBefore, detail: { before: roomBefore, after: room } };
  });
  const next = await ctx.call('get_document_overview', {}, { target: false, note: 'call after the reopen, no join_room' });
  ctx.check('the next call works without join_room', !next.isError && next.outcome === 'applied', { code: next.code, text: next.text.slice(0, 200) });
  ctx.check('and lands in the same file', next.meta?.target?.file === ctx.target.file, next.meta?.target);
  const rooms = await ctx.rooms();
  ctx.check('the relay lists the same room as before', rooms.text.includes(roomBefore), rooms.text.slice(0, 300));
}
