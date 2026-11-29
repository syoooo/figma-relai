// 118 (0.8.3). token_debt draws the line between layers and borrows by collection: a
// semantic token aliasing a primitive in another collection is a layer (counted in
// layerAliases, never listed), and one component's token aliasing another component's
// token in the same collection is still a borrow.
export const meta = { title: '118 token_debt: an alias into another collection is a layer' };

export default async function (ctx) {
  const mk = await ctx.script(
    `const prim = figma.variables.createVariableCollection("relai-smoke-118-primitives");
     const sem = figma.variables.createVariableCollection("relai-smoke-118-semantic");
     const pm = prim.modes[0].modeId, sm = sem.modes[0].modeId;
     const blue = figma.variables.createVariable("relai-smoke-118-Blue/500", prim, "COLOR");
     blue.setValueForMode(pm, { r: 0.2, g: 0.4, b: 1, a: 1 });
     const own = figma.variables.createVariable("_relai-smoke-118-Shadow/x", prim, "COLOR");
     own.setValueForMode(pm, { r: 0, g: 0, b: 0, a: 0.1 });
     const make = (name, target) => {
       const v = figma.variables.createVariable(name, sem, "COLOR");
       v.setValueForMode(sm, figma.variables.createVariableAlias(target));
       return v;
     };
     const icon = make("relai-smoke-118-Icon/fill", blue);
     make("relai-smoke-118-Shadow/x", own);
     make("relai-smoke-118-Button/bg", blue);
     make("relai-smoke-118-Menu/icon", icon);
     return { ids: [prim.id, sem.id] };`,
    { note: 'two collections: primitives, and semantic tokens on them' }
  );
  const ids = mk.json?.result?.ids ?? [];
  ctx.check('made the two collections', ids.length === 2, mk.text.slice(0, 200));
  const r = await ctx.call('analyze_design', { aspect: 'token_debt' }, { note: 'token_debt' });
  const d = r.json?.data ?? {};
  const listed = (d.borrowedTokens ?? []).map((b) => `${b.token} → ${b.aliases}`);
  ctx.note('token_debt', { summary: r.json?.summary, borrowCount: d.borrowCount, layerAliases: d.layerAliases, listed, criterion: d.criterion });
  ctx.check('only the same-collection alias is a borrow', listed.length === 1 && listed[0] === 'relai-smoke-118-Menu/icon → relai-smoke-118-Icon/fill', listed);
  ctx.check('the three aliases into primitives are counted as layers', d.layerAliases === 3, d.layerAliases);
  ctx.check('the criterion says so', /another collection/.test(d.criterion ?? ''), d.criterion);
  await ctx.script(`for (const id of ${JSON.stringify(ids)}) (await figma.variables.getVariableCollectionByIdAsync(id))?.remove(); return true;`, { note: 'cleanup' });
}
