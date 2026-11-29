// 15. manage_components instantiate with a key that action:list gave: the instance appears.
export const meta = { title: '15 instantiate by a listed key' };

export default async function (ctx) {
  const mk = await ctx.script(
    `const c = figma.createComponent(); c.name = "relai-smoke-15 chip"; c.x = 44900; c.resize(60, 24); return { id: c.id };`,
    { note: 'a local component' }
  );
  const compId = mk.json?.result?.id;
  const list = await ctx.call('manage_components', { action: 'list' }, { note: 'list components' });
  const found = JSON.stringify(list.json ?? {}).includes('relai-smoke-15 chip');
  const items = list.json?.data?.components ?? list.json?.components ?? (Array.isArray(list.json) ? list.json : list.json?.data ?? []);
  const entry = (Array.isArray(items) ? items : []).find((c) => c.name === 'relai-smoke-15 chip');
  ctx.check('the list names the component with a key', found && !!entry?.key, list.text.slice(0, 400));
  const inst = await ctx.call('manage_components', { action: 'instantiate', componentKey: entry?.key, x: 45000, y: 100 }, { note: 'instantiate by that key' });
  ctx.check('instantiate succeeds', !inst.isError && inst.outcome === 'applied', inst.text.slice(0, 300));
  const instId = inst.json?.id ?? inst.json?.data?.id;
  const after = await ctx.script(
    `const n = await figma.getNodeByIdAsync(${JSON.stringify(instId ?? '')}); return n ? { type: n.type, main: (await n.getMainComponentAsync())?.id } : null;`,
    { note: 'the instance on the canvas' }
  );
  ctx.check('an instance of that component is on the canvas', after.json?.result?.type === 'INSTANCE' && after.json?.result?.main === compId, after.json?.result);
  await ctx.script(`for (const id of ${JSON.stringify([instId, compId])}) (await figma.getNodeByIdAsync(id ?? ''))?.remove(); return true;`, { note: 'cleanup' });
}
