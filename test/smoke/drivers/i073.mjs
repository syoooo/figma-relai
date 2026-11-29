// 73 (0.8.0). A room change asks once: the session's plugin moves to another file (in
// Figma: switching the file to a branch), the first call is room_changed and names
// that file, the second goes through; with a matching expect_file it goes at once;
// closing and reopening the same file never asks. The fake host cannot make a branch,
// so the other file stands in for it (item 41, in Figma, covers the branch itself).
export const meta = { title: '73 room change asks once' };

export default async function (ctx) {
  const first = await ctx.call('get_document_overview', {}, { target: false, note: 'the session pairs on its own' });
  ctx.check('the session paired with the first file', !first.isError && first.meta?.target?.file === ctx.target.file, first.meta?.target);
  const nameB = ctx.mode === 'fake' ? ctx.host.file('b').name : '(the branch)';
  await ctx.pause('Switch this file to a branch (the plugin reopens there). Go after the panel shows connected.', async (host) => {
    await host.closePlugin('a');
    await host.openPlugin('b');
  });
  const moved = await ctx.call('get_document_overview', {}, { target: false, note: 'first call after the move' });
  ctx.check('the first call is room_changed / not_applied and names the new file', moved.code === 'room_changed' && moved.outcome === 'not_applied' && moved.text.includes(nameB), { code: moved.code, text: moved.text.slice(0, 300) });
  const again = await ctx.call('get_document_overview', {}, { target: false, note: 'the same call again' });
  ctx.check('sending it again goes through, in the new file', !again.isError && again.meta?.target?.file === nameB, { code: again.code, target: again.meta?.target });

  await ctx.pause('Switch back to the main file. Go after the panel shows connected.', async (host) => {
    await host.closePlugin('b');
    await host.openPlugin('a');
  });
  const named = await ctx.call('get_document_overview', { expect_file: ctx.target.file }, { target: false, note: 'move back, naming the file' });
  ctx.check('with a matching expect_file it goes through at once', !named.isError && named.meta?.target?.file === ctx.target.file, { code: named.code, text: named.text.slice(0, 200) });

  await ctx.pause('Close the plugin and run it again in the same file. Go after it shows connected.', async (host) => {
    await host.closePlugin('a');
    await host.openPlugin('a');
  });
  const same = await ctx.call('get_document_overview', {}, { target: false, note: 'after reopening the same file' });
  ctx.check('reopening the same file never asks', !same.isError && same.code !== 'room_changed', { code: same.code, text: same.text.slice(0, 200) });
}
