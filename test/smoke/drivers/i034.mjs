// 34. A write to a variable a precedent refers to carries precedents:[…]; reads never do.
export const meta = { title: '34 precedents ride writes to their variable' };

export default async function (ctx) {
  const v = await ctx.makeVar('relai-smoke-34');
  const rec = await ctx.call('manage_conventions', { action: 'record_precedent', kind: 'intent', text: 'relai-smoke 34: this red is intended', refs: { tokens: [v] } }, { note: 'record a precedent on the variable' });
  ctx.check('the precedent is recorded', !rec.isError && !!rec.json?.id, rec.text.slice(0, 300));
  const w = await ctx.call('manage_variables', { action: 'update', variableId: v, value: { r: 0.8, g: 0, b: 0, a: 1 } }, { note: 'write to the variable' });
  ctx.check('the write carries the precedent', !w.isError && JSON.stringify(w.json?.precedents ?? []).includes('relai-smoke 34'), w.text.slice(0, 400));
  const cols = await ctx.call('manage_variables', { action: 'list_collections' }, { note: 'read collections' });
  const colId = JSON.stringify(cols.json ?? cols.text).match(/"id":\s*"(VariableCollectionId:[^"]+)"[^}]*?"name":\s*"relai-smoke"|"name":\s*"relai-smoke"[^}]*?"id":\s*"(VariableCollectionId:[^"]+)"/);
  const r = await ctx.call('manage_variables', { action: 'list', collectionId: colId?.[1] ?? colId?.[2] }, { note: 'read the variable' });
  ctx.check('the read carries no precedents', !r.isError && r.text.includes('relai-smoke-34') && !r.text.includes('"precedents"'), r.text.slice(0, 300));
  await ctx.call('manage_conventions', { action: 'remove_precedent', id: rec.json?.id }, { note: 'cleanup precedent' });
  await ctx.script(`const x = await figma.variables.getVariableByIdAsync(${JSON.stringify(v)}); if (x) x.remove(); return true;`, { note: 'cleanup variable' });
}
