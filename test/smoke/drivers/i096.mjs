// 96. Reads carry a receipt naming the file; so does a failing command.
export const meta = { title: '96 receipts on reads and failures' };

export default async function (ctx) {
  const file = ctx.target.file;
  const r = await ctx.call('get_document_overview', {}, { target: 'file', note: 'read without room' });
  const last = r.texts[r.texts.length - 1] ?? '';
  ctx.check('the read ends with a [relai] line naming the file', last.startsWith('[relai]') && last.includes(file), last);
  const f = await ctx.call('get_node_details', { nodeId: '0:999999' }, { target: 'file', note: 'failing read' });
  const fr = f.receipts.join(' ');
  ctx.check('the failing command has a [relai] line naming the file', f.isError && fr.includes(file), { code: f.code, receipt: fr });
}
