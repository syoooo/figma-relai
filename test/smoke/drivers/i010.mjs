// 10. layoutWrap WRAP with a VERTICAL layout: "only valid when layoutMode is HORIZONTAL".
export const meta = { title: '10 VERTICAL with WRAP' };

export default async function (ctx) {
  const f = await ctx.call('create_node', { type: 'frame', x: 41300, y: 0, width: 200, height: 100, name: 'relai-smoke-10' }, { note: 'frame' });
  const id = f.json?.id;
  const r = await ctx.call('set_properties', { nodeIds: [id], properties: { layoutMode: 'VERTICAL', layoutWrap: 'WRAP' } }, { note: 'VERTICAL + WRAP' });
  ctx.check('refused', r.isError, { outcome: r.outcome, code: r.code });
  ctx.check('the error says WRAP is only valid when layoutMode is HORIZONTAL', /only valid when layoutMode is HORIZONTAL/.test(r.text), r.text.slice(0, 400));
  const after = await ctx.script(`const n = await figma.getNodeByIdAsync(${JSON.stringify(id)}); return { layoutMode: n.layoutMode, layoutWrap: n.layoutWrap };`, { note: 'frame after' });
  ctx.check('the frame does not wrap', after.json?.result?.layoutWrap === 'NO_WRAP', after.json?.result);
  ctx.note('layoutModeAfter', after.json?.result?.layoutMode);
  await ctx.script(`(await figma.getNodeByIdAsync(${JSON.stringify(id ?? '')}))?.remove(); return true;`, { note: 'cleanup' });
}
