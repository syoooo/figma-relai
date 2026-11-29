// 26. dryRun on batch_execute and set_properties: the plan comes back, the canvas is untouched.
export const meta = { title: '26 dryRun leaves the canvas alone' };

export default async function (ctx) {
  const mk = await ctx.call('create_node', { type: 'rectangle', x: 46000, y: 0, width: 30, height: 30, name: 'relai-smoke-26' }, { note: 'rectangle' });
  const id = mk.json?.id;
  const p = await ctx.call('set_properties', { nodeIds: [id], properties: { opacity: 0.3 }, dryRun: true }, { note: 'set_properties dryRun' });
  ctx.check('set_properties dryRun returns a plan', !p.isError && /dry|plan/i.test(p.text), p.text.slice(0, 300));
  const b = await ctx.call('batch_execute', { commands: [{ command: 'delete_node', params: { nodeId: id } }], dryRun: true }, { note: 'batch_execute dryRun: delete' });
  ctx.check('batch_execute dryRun returns the command list and says nothing ran', b.json?.dryRun === true && b.json?.commandCount === 1 && /Nothing was executed/.test(b.text), b.text.slice(0, 300));
  const after = await ctx.script(`const n = await figma.getNodeByIdAsync(${JSON.stringify(id)}); return n ? { opacity: n.opacity, alive: !n.removed } : null;`, { note: 'node after' });
  ctx.check('the node is still there with its opacity', after.json?.result?.alive === true && after.json?.result?.opacity === 1, after.json?.result);
  await ctx.script(`(await figma.getNodeByIdAsync(${JSON.stringify(id ?? '')}))?.remove(); return true;`, { note: 'cleanup' });
}
