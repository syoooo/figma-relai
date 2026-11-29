// 13. Padding on a RECTANGLE: the error says it is a RECTANGLE, not "Node not found".
export const meta = { title: '13 padding on a rectangle' };

export default async function (ctx) {
  const f = await ctx.call('create_node', { type: 'rectangle', x: 42200, y: 0, width: 30, height: 30, name: 'relai-smoke-13' }, { note: 'rectangle' });
  const id = f.json?.id;
  const r = await ctx.call('set_properties', { nodeIds: [id], properties: { paddingTop: 8 } }, { note: 'padding on the rectangle' });
  ctx.check('refused', r.isError, { code: r.code, outcome: r.outcome });
  ctx.check('the error names RECTANGLE, not "Node not found"', /RECTANGLE/.test(r.text) && !/not found/i.test(r.text), r.text.slice(0, 300));
  await ctx.script(`(await figma.getNodeByIdAsync(${JSON.stringify(id ?? '')}))?.remove(); return true;`, { note: 'cleanup' });
}
