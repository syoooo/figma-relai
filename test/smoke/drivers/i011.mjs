// 11. width: 0 is rejected at the schema boundary, before anything reaches Figma.
export const meta = { title: '11 width 0 at the schema' };

export default async function (ctx) {
  const f = await ctx.call('create_node', { type: 'rectangle', x: 41600, y: 0, width: 30, height: 30, name: 'relai-smoke-11' }, { note: 'rectangle' });
  const id = f.json?.id;
  const r = await ctx.call('set_properties', { nodeIds: [id], properties: { width: 0 } }, { note: 'width 0' });
  ctx.check('rejected as invalid input', r.isError && /Input validation|invalid/i.test(r.text || r.thrown || ''), (r.text || r.thrown || '').slice(0, 300));
  ctx.check('it never reached the plugin (no [relai] receipt)', r.receipts.length === 0 && !r.meta?.calls?.length, { receipts: r.receipts, meta: r.meta });
  const w = await ctx.script(`return (await figma.getNodeByIdAsync(${JSON.stringify(id)})).width;`, { note: 'width after' });
  ctx.check('the rectangle keeps its width', w.json?.result === 30, w.json?.result);
  await ctx.script(`(await figma.getNodeByIdAsync(${JSON.stringify(id ?? '')}))?.remove(); return true;`, { note: 'cleanup' });
}
