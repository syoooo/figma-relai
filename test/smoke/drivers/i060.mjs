// 60 (0.7.11). A precedent's token ref has to name a variable: a bare N:M is read as
// VariableID:N:M and surfaces on a later write to that variable; an id that names no
// variable is refused and nothing is saved.
export const meta = { title: '60 a token ref has to name a variable' };

export default async function (ctx) {
  const varId = await ctx.makeVar('relai-smoke-60');
  const bare = varId.replace(/^VariableID:/, '');
  const before = await ctx.call('manage_conventions', { action: 'list_precedents' }, { note: 'precedents before' });
  const ok = await ctx.call('manage_conventions', { action: 'record_precedent', kind: 'decision', text: 'relai-smoke 60: this colour stays red.', refs: { tokens: [bare] } }, { note: 'record with a bare N:M token ref' });
  const pid = ok.json?.id ?? ok.json?.precedent?.id ?? (ok.text.match(/"id":\s*"([^"]+)"/) || [])[1];
  ctx.check('a bare N:M token ref is accepted', !ok.isError && pid, ok.text.slice(0, 300));
  const listed = await ctx.call('manage_conventions', { action: 'list_precedents' }, { note: 'precedents after the bare ref' });
  ctx.check('the saved ref carries the VariableID: prefix', listed.text.includes(`"${varId}"`), listed.text.slice(0, 400));

  const w = await ctx.call('manage_variables', { action: 'update', variableId: varId, description: 'relai-smoke 60' }, { note: 'write to the referenced variable' });
  ctx.check('the write applies', w.outcome === 'applied', { code: w.code, text: w.text.slice(0, 200) });
  ctx.check('the write surfaces the precedent first', w.json && Object.keys(w.json)[0] === 'precedents' && /relai-smoke 60/.test(JSON.stringify(w.json.precedents)), w.text.slice(0, 400));

  const ghost = 'VariableID:9999:9999';
  const bad = await ctx.call('manage_conventions', { action: 'record_precedent', kind: 'decision', text: 'relai-smoke 60: names no variable.', refs: { tokens: [ghost] } }, { note: 'record with an id that names no variable' });
  ctx.check('an id that names no variable is an error that says nothing was saved', bad.isError && /No variable found for token ref/.test(bad.text) && /nothing was saved/.test(bad.text), { code: bad.code, outcome: bad.outcome, text: bad.text.slice(0, 300) });
  ctx.check('and is not_applied, so the agent fixes it and sends it again', bad.outcome === 'not_applied' && bad.code === 'invalid_params', { code: bad.code, outcome: bad.outcome });
  const after = await ctx.call('manage_conventions', { action: 'list_precedents' }, { note: 'precedents after the refused ref' });
  ctx.check('the refused precedent is not in the list', !/names no variable/.test(after.text), after.text.slice(0, 300));
  ctx.note('precedents before', before.text.slice(0, 200));

  if (pid) await ctx.call('manage_conventions', { action: 'remove_precedent', id: pid }, { note: 'cleanup precedent' });
  await ctx.script(`(await figma.variables.getVariableByIdAsync(${JSON.stringify(varId)}))?.remove(); return true;`, { note: 'cleanup variable' });
}
