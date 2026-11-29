// 18. A batch with a failing command in the middle: the later commands still run, each item's error is readable.
export const meta = { title: '18 batch with a failure in the middle' };

export default async function (ctx) {
  const f = await ctx.call('create_node', { type: 'rectangle', x: 42800, y: 0, width: 30, height: 30, name: 'relai-smoke-18' }, { note: 'rectangle' });
  const id = f.json?.id;
  const r = await ctx.batch(
    [
      { command: 'set_opacity', params: { nodeId: id, opacity: 0.6 } },
      { command: 'set_opacity', params: { nodeId: '9999:9999', opacity: 0.5 } },
      { command: 'rename_node', params: { nodeId: id, name: 'relai-smoke-18-renamed' } },
    ],
    { note: 'batch: ok, missing node, ok' }
  );
  const results = Array.isArray(r.json) ? r.json : [];
  ctx.check('three results come back', results.length === 3, r.text.slice(0, 500));
  ctx.check('the first and the last ran, the middle failed', results[0]?.success === true && results[1]?.success === false && results[2]?.success === true, results.map((x) => x.success));
  ctx.check("the middle item's error names the missing node", /9999:9999/.test(JSON.stringify(results[1] ?? {})), results[1]);
  const after = await ctx.script(`const n = await figma.getNodeByIdAsync(${JSON.stringify(id)}); return { opacity: n.opacity, name: n.name };`, { note: 'node after' });
  ctx.check('the canvas has both writes', Math.abs((after.json?.result?.opacity ?? 0) - 0.6) < 0.01 && after.json?.result?.name === 'relai-smoke-18-renamed', after.json?.result);
  await ctx.script(`(await figma.getNodeByIdAsync(${JSON.stringify(id ?? '')}))?.remove(); return true;`, { note: 'cleanup' });
}
