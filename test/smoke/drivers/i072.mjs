// 72 (0.8.0). expect_file is checked before anything is sent: a wrong name is
// wrong_file / not_applied, the canvas is unchanged, and the error names the actual
// file and the room where the expected one is open. The 0.7.11-plugin half is in i072old.
export const meta = { title: '72 expect_file is checked before sending', files: ['a', 'b'] };

const count = (ctx) => ctx.script('return figma.currentPage.children.length;', { note: 'nodes on the page' });

export default async function (ctx) {
  const before = (await count(ctx)).json?.result;
  const r = await ctx.call('create_node', { type: 'rectangle', x: 45400, y: 0, width: 20, height: 20, name: 'relai-smoke-72', room: ctx.target.room, expect_file: ctx.target.fileB }, { target: false, note: 'write to A expecting B' });
  ctx.check('wrong_file, not_applied, isError', r.isError && r.code === 'wrong_file' && r.outcome === 'not_applied', { code: r.code, outcome: r.outcome });
  ctx.check('the error names the actual file', r.text.includes(`"${ctx.target.file}"`), r.text.slice(0, 300));
  ctx.check('the error names the room where the expected file is open', r.text.includes(ctx.target.roomB), r.text.slice(0, 300));
  const after = (await count(ctx)).json?.result;
  ctx.check('the canvas is unchanged', typeof before === 'number' && before === after, { before, after });
  const none = await ctx.call('get_document_overview', { room: ctx.target.room, expect_file: 'relai-smoke no such file' }, { target: false, note: 'expect a file nobody has open' });
  ctx.check('a file nobody has open: wrong_file saying no plugin is on it', none.code === 'wrong_file' && /No connected plugin is on/.test(none.text), none.text.slice(0, 300));
}
