// 14. set_text with a range past the end of the text: a range error naming the character count.
export const meta = { title: '14 text range out of bounds' };

export default async function (ctx) {
  const f = await ctx.call('create_node', { type: 'text', x: 42500, y: 0, text: 'twelve chars', name: 'relai-smoke-14' }, { note: 'text of 12 characters' });
  const id = f.json?.id;
  const r = await ctx.call('set_text', { nodeId: id, range: { start: 0, end: 40, fontSize: 20 } }, { note: 'range [0, 40) on 12 characters' });
  ctx.check('refused', r.isError, { code: r.code, outcome: r.outcome });
  ctx.check('the error names the range and the 12 characters', /Invalid range/.test(r.text) && /12 characters/.test(r.text), r.text.slice(0, 300));
  await ctx.script(`(await figma.getNodeByIdAsync(${JSON.stringify(id ?? '')}))?.remove(); return true;`, { note: 'cleanup' });
}
