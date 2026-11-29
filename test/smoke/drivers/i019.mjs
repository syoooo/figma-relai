// 19. create_node frame, auto-layout on it with set_properties, create_node text inside with parentId: all succeed.
export const meta = { title: '19 frame, auto-layout and a text inside' };

export default async function (ctx) {
  const f = await ctx.call('create_node', { type: 'frame', x: 43100, y: 0, width: 240, height: 80, name: 'relai-smoke-19' }, { note: 'frame' });
  const id = f.json?.id;
  ctx.check('the frame was created', !!id && !f.isError, f.text.slice(0, 200));
  const l = await ctx.call('set_properties', { nodeIds: [id], properties: { layoutMode: 'VERTICAL', paddingTop: 12, paddingLeft: 12, itemSpacing: 8 } }, { note: 'auto-layout on the frame' });
  ctx.check('auto-layout was set', !l.isError && l.outcome === 'applied', { outcome: l.outcome, text: l.text.slice(0, 200) });
  const t = await ctx.call('create_node', { type: 'text', parentId: id, text: 'relai-smoke 19 inside' }, { note: 'text inside the frame' });
  ctx.check('the text was created', !t.isError && !!t.json?.id, t.text.slice(0, 200));
  const after = await ctx.script(
    `const n = await figma.getNodeByIdAsync(${JSON.stringify(id)}); return { layoutMode: n.layoutMode, paddingTop: n.paddingTop, itemSpacing: n.itemSpacing, kids: n.children.map((c) => [c.type, c.characters]) };`,
    { note: 'frame after' }
  );
  const a = after.json?.result;
  ctx.check('the frame is a vertical auto-layout with the text inside', a?.layoutMode === 'VERTICAL' && a?.paddingTop === 12 && a?.itemSpacing === 8 && a?.kids?.[0]?.[0] === 'TEXT' && a?.kids?.[0]?.[1] === 'relai-smoke 19 inside', a);
  await ctx.script(`(await figma.getNodeByIdAsync(${JSON.stringify(id ?? '')}))?.remove(); return true;`, { note: 'cleanup' });
}
