// 23. get_design_system: local components with usage counts and the library variable
// collections; a second call says cached, refresh:true rescans.
export const meta = { title: '23 design system inventory and its cache' };

export default async function (ctx) {
  const mk = await ctx.script(
    `const c = figma.createComponent(); c.name = "relai-smoke-23 badge"; c.x = 45600; c.resize(40, 20);
     const a = c.createInstance(); a.x = 45700; const b = c.createInstance(); b.x = 45800;
     return { comp: c.id, inst: [a.id, b.id] };`,
    { note: 'a component with two instances' }
  );
  const fx = mk.json?.result ?? {};
  const first = await ctx.call('get_design_system', {}, { note: 'first scan' });
  const s1 = JSON.stringify(first.json ?? {});
  ctx.check('the scan succeeds', !first.isError, first.text.slice(0, 300));
  const local = first.json?.data?.components?.local?.items ?? first.json?.components?.local?.items ?? [];
  const badge = local.find((c) => c.name === 'relai-smoke-23 badge');
  ctx.check('the local component is listed with its usage count (2)', !!badge && badge.usages === 2, badge ?? s1.slice(0, 500));
  ctx.check('remote-used items and library variable collections are reported', Array.isArray(first.json?.components?.remoteUsed?.items) && Array.isArray(first.json?.variables?.libraryCollections), s1.slice(0, 600));
  const second = await ctx.call('get_design_system', {}, { note: 'second scan' });
  ctx.check('the second call says cached', /cached/i.test(second.text) && /"cached":\s*true|cached/.test(second.text), second.text.slice(0, 300));
  await ctx.script(`const c = await figma.getNodeByIdAsync(${JSON.stringify(fx.comp ?? '')}); const x = c.createInstance(); x.x = 45900; return x.id;`, { note: 'a third instance' }).then((r) => (fx.inst = [...(fx.inst ?? []), r.json?.result]));
  const stale = await ctx.call('get_design_system', {}, { note: 'cached scan after the third instance' });
  const fresh = await ctx.call('get_design_system', { refresh: true }, { note: 'refresh:true' });
  const count = (r) => (r.json?.data?.components?.local?.items ?? r.json?.components?.local?.items ?? []).find((c) => c.name === 'relai-smoke-23 badge')?.usages;
  ctx.check('refresh:true rescans (3 uses; the cached answer still says 2)', count(fresh) === 3 && count(stale) === 2 && !/"cached":\s*true/.test(fresh.text), { stale: count(stale), fresh: count(fresh) });
  await ctx.script(`for (const id of ${JSON.stringify([...(fx.inst ?? []), fx.comp])}) (await figma.getNodeByIdAsync(id ?? ''))?.remove(); return true;`, { note: 'cleanup' });
}
