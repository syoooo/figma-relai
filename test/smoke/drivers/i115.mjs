// 115 (0.8.3). Variables without a WEB code syntax are reported: the readiness audit counts
// them, and validate_design_rules names the bound tokens that lack one.
export const meta = { title: '115 missing WEB code syntax is reported' };

export default async function (ctx) {
  const bare = await ctx.makeVar('relai-smoke-N5/bare');
  const named = await ctx.makeVar('relai-smoke-N5/named');
  const sx = await ctx.call('manage_variables', { action: 'set_code_syntax', variableId: named, platform: 'WEB', value: 'var(--relai-smoke-n5-named)' }, { note: 'give one variable a WEB code syntax' });
  ctx.check('code syntax set', !sx.isError, sx.text.slice(0, 200));
  const fr = await ctx.call('create_node', { type: 'frame', x: 45600, y: 0, width: 100, height: 40, name: 'relai-smoke-N5' }, { note: 'a frame' });
  const frameId = fr.json?.id;
  const kids = [];
  for (const [i, v] of [bare, named].entries()) {
    const k = await ctx.call('create_node', { type: 'rectangle', parentId: frameId, x: i * 50, y: 0, width: 40, height: 40, name: `relai-smoke-N5-${i}` }, { note: `rectangle ${i}` });
    kids.push(k.json?.id);
    const b = await ctx.call('manage_variables', { action: 'bind', nodeId: k.json?.id, variableId: v, property: 'fills/0/color' }, { note: `bind rectangle ${i}` });
    ctx.check(`rectangle ${i} bound`, !b.isError, b.text.slice(0, 200));
  }
  const v = await ctx.call('validate_design_rules', { nodeId: frameId }, { note: 'validate the frame' });
  const rule = (v.json?.data?.results ?? []).find((x) => x.rule === 'token_code_syntax');
  ctx.note('token_code_syntax', rule);
  ctx.check('token_code_syntax fails naming only the bare token', rule && rule.passed === false && rule.message.includes('relai-smoke-N5/bare') && !rule.message.includes('relai-smoke-N5/named') && rule.fix?.args?.action === 'set_code_syntax', rule ?? v.text.slice(0, 400));
  const r = await ctx.call('analyze_design', { aspect: 'readiness' }, { note: 'readiness' });
  ctx.check('readiness counts one of the two variables with a WEB code syntax', /"variablesWithWebCodeSyntax":\s*1\b/.test(r.text) && /"variableCount":\s*2\b/.test(r.text), r.text.slice(0, 600));
  const part = r.json?.data?.parts?.find((x) => x.key === 'codeSyntax');
  ctx.check('readiness gives half the code syntax points', part?.score === 5 && part?.max === 10, part);
  await ctx.call('edit_structure', { operation: 'delete', nodeIds: [frameId] }, { note: 'cleanup frame' });
  await ctx.script(`for (const id of ${JSON.stringify([bare, named])}) (await figma.variables.getVariableByIdAsync(id))?.remove(); return true;`, { note: 'cleanup variables' });
}
