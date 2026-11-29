// 62 (0.7.11). join_room names the file it joined, and the next command without a room
// lands there; a room with no plugin says so.
export const meta = { title: '62 join_room names the file', files: ['a', 'b'] };

export default async function (ctx) {
  const j = await ctx.call('join_room', { room: ctx.target.roomB }, { target: false, note: 'join the second file' });
  ctx.check('the reply names the second file', !j.isError && j.text.includes(`"${ctx.target.fileB}"`), j.text.slice(0, 300));
  const w = await ctx.call('get_document_overview', {}, { target: false, note: 'next command, no room' });
  ctx.check('the next command lands in the second file', !w.isError && w.text.includes(ctx.target.fileB) && !w.text.includes(ctx.target.file), w.text.slice(0, 300));
  const e = await ctx.call('join_room', { room: 'relai-smoke-62-empty' }, { target: false, note: 'join a room with no plugin' });
  ctx.check('a room with no plugin: no plugin is there yet', /no plugin is there yet/.test(e.text), e.text.slice(0, 300));
  // put the session back on the first file
  await ctx.call('join_room', { room: ctx.target.room }, { target: false, note: 'back to the first file' });
}
