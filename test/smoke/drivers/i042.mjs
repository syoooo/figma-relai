// 42. The session follows a plugin that moved: switch the file to one of its branches
// mid-session (a new root.name mints a fresh room) and the next command is refused once
// with room_changed naming the new file; sent again it works, without join_room.
export const meta = { title: '42 switching to a branch mid-session', needs: ['designer: switch the open file to one of its branches'] };

const BRANCH = 'Smoke file A (relai-smoke branch)';

export default async function (ctx) {
  const first = await ctx.call('get_document_overview', {}, { target: false, note: 'session pairs with the file' });
  ctx.check('paired with the file', !first.isError && first.meta?.target?.file === ctx.target.file, first.meta?.target);
  const branchName = ctx.mode === 'fake' ? BRANCH : null;
  await ctx.pause('Switch the open file to one of its branches (Figma reopens it; run the plugin there). Then go.', async (host) => {
    await host.closePlugin();
    // A branch carries the main file's plugin data but has a name of its own
    host.file().root.name = BRANCH;
    await host.openPlugin();
  });
  const moved = await ctx.call('get_document_overview', {}, { target: false, note: 'first command after the switch' });
  ctx.check('refused once with room_changed, nothing sent', moved.code === 'room_changed' && moved.outcome === 'not_applied', { code: moved.code, outcome: moved.outcome, text: moved.text.slice(0, 300) });
  ctx.check('the error names the new file', branchName ? moved.text.includes(branchName) : /moved from .* to /.test(moved.text), moved.text.slice(0, 400));
  ctx.check('it does not say the plugin is not open', !/not open/i.test(moved.text), moved.text.slice(0, 200));
  const again = await ctx.call('get_document_overview', {}, { target: false, note: 'sent again' });
  ctx.check('sent again it works without join_room', !again.isError && again.outcome === 'applied', { code: again.code, text: again.text.slice(0, 200) });
  ctx.check('in the branch', branchName ? again.meta?.target?.file === branchName : again.meta?.target?.file !== ctx.target.file, again.meta?.target);
  const third = await ctx.call('get_document_overview', {}, { target: false, note: 'a third call' });
  ctx.check('it asks only once', !third.isError, { code: third.code });
}
