// 82. Bulk set_text is checked item by item: one item on a fenced page blocks the whole call.
export const meta = { title: '82 bulk set_text across a fence', setup: true, needs: ['setup'] };

export default async function (ctx) {
  const fx = ctx.need('fencedTextId', 'homeTextId');
  const before = await ctx.script(`return [(await figma.getNodeByIdAsync(${JSON.stringify(fx.homeTextId)})).characters, (await figma.getNodeByIdAsync(${JSON.stringify(fx.fencedTextId)})).characters];`, { note: 'texts before' });
  const r = await ctx.call('set_text', { items: [{ nodeId: fx.homeTextId, text: 'relai-smoke 82 written' }, { nodeId: fx.fencedTextId, text: 'relai-smoke 82 written' }] }, { note: 'bulk set_text, one item fenced' });
  ctx.check('refused with guard_blocked', r.code === 'guard_blocked' && r.outcome === 'not_applied', { code: r.code, outcome: r.outcome, text: r.text.slice(0, 300) });
  const after = await ctx.script(`return [(await figma.getNodeByIdAsync(${JSON.stringify(fx.homeTextId)})).characters, (await figma.getNodeByIdAsync(${JSON.stringify(fx.fencedTextId)})).characters];`, { note: 'texts after' });
  ctx.check('nothing was written, the non-fenced item included', JSON.stringify(before.json?.result) === JSON.stringify(after.json?.result), { before: before.json?.result, after: after.json?.result });
}
