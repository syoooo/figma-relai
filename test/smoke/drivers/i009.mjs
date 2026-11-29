// 9. FILL on a child whose parent has no auto-layout: the error names the parent and its layoutMode.
// A child that is itself an auto-layout frame gets that message; a plain shape child is
// refused earlier, by the "needs auto-layout on the node or its parent" check, which
// names the parent and its layoutMode too.
export const meta = { title: '9 FILL without an auto-layout parent' };

export default async function (ctx) {
  const f = await ctx.call('create_node', { type: 'frame', x: 41000, y: 0, width: 200, height: 100, name: 'relai-smoke-9-parent' }, { note: 'frame without auto-layout' });
  const kid = await ctx.call('create_node', { type: 'frame', parentId: f.json?.id, width: 80, height: 40, name: 'relai-smoke-9-row' }, { note: 'child frame' });
  const rect = await ctx.call('create_node', { type: 'rectangle', parentId: f.json?.id, width: 20, height: 20, name: 'relai-smoke-9-shape' }, { note: 'child rectangle' });
  ctx.check('the frame and its children were created', !!f.json?.id && !!kid.json?.id && !!rect.json?.id, { frame: f.text.slice(0, 120), kid: kid.text.slice(0, 120), rect: rect.text.slice(0, 120) });
  await ctx.call('set_properties', { nodeIds: [kid.json?.id], properties: { layoutMode: 'HORIZONTAL' } }, { note: 'the child frame is an auto-layout row' });
  const r = await ctx.call('set_properties', { nodeIds: [kid.json?.id], properties: { layoutSizingHorizontal: 'FILL' } }, { note: 'FILL on the child frame' });
  ctx.check('FILL on the child frame is refused', r.isError, { outcome: r.outcome, code: r.code });
  ctx.check('the error names the parent and its layoutMode', r.text.includes('Parent "relai-smoke-9-parent"') && /layoutMode NONE/.test(r.text), r.text.slice(0, 400));
  const s = await ctx.call('set_properties', { nodeIds: [rect.json?.id], properties: { layoutSizingHorizontal: 'FILL' } }, { note: 'FILL on the child rectangle' });
  ctx.check('FILL on the child rectangle is refused, saying it needs auto-layout and naming the parent and its layoutMode', s.isError && /requires auto-layout/.test(s.text) && s.text.includes('Parent "relai-smoke-9-parent"') && /layoutMode NONE/.test(s.text), s.text.slice(0, 400));
  ctx.note('rectangleChildWording', s.text.slice(0, 300));
  const sizing = await ctx.script(`return await Promise.all(${JSON.stringify([kid.json?.id, rect.json?.id])}.map(async (id) => (await figma.getNodeByIdAsync(id)).layoutSizingHorizontal));`, { note: 'sizing after' });
  ctx.check('neither child was set to FILL', JSON.stringify(sizing.json?.result) === JSON.stringify(['FIXED', 'FIXED']), sizing.json?.result);
  await ctx.script(`(await figma.getNodeByIdAsync(${JSON.stringify(f.json?.id ?? '')}))?.remove(); return true;`, { note: 'cleanup' });
}
