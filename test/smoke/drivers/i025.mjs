// 25. A shape fill never tokenizes to a TEXT_FILL-scoped variable, even an exact colour match.
export const meta = { title: '25 shape fill and a TEXT_FILL variable' };

export default async function (ctx) {
  const mk = await ctx.script(
    `const c = figma.variables.createVariableCollection("relai-smoke-25");
     const v = figma.variables.createVariable("smoke25/text-ink", c, "COLOR");
     v.setValueForMode(c.modes[0].modeId, { r: 0.1, g: 0.3, b: 0.8, a: 1 }); v.scopes = ["TEXT_FILL"];
     const r = figma.createRectangle(); r.name = "relai-smoke-25"; r.x = 46600;
     r.fills = [{ type: "SOLID", color: { r: 0.1, g: 0.3, b: 0.8 } }];
     return { col: c.id, v: v.id, rect: r.id };`,
    { note: 'a TEXT_FILL variable and a shape with exactly its colour' }
  );
  const fx = mk.json?.result ?? {};
  const scan = await ctx.call('analyze_design', { aspect: 'tokens', nodeId: fx.rect }, { note: 'token audit' });
  ctx.check('the audit does not offer the TEXT_FILL variable for the shape', !scan.isError && !scan.text.includes('smoke25/text-ink'), scan.text.slice(0, 400));
  const fix = await ctx.call('manage_variables', { action: 'tokenize', nodeId: fx.rect, fix: true }, { note: 'tokenize fix:true' });
  const bound = await ctx.script(`const n = await figma.getNodeByIdAsync(${JSON.stringify(fx.rect)}); return n.fills[0].boundVariables?.color?.id ?? null;`, { note: 'binding after' });
  ctx.check('tokenize binds nothing', !fix.isError && bound.json?.result === null, { fix: fix.text.slice(0, 300), bound: bound.json?.result });
  await ctx.script(`(await figma.getNodeByIdAsync(${JSON.stringify(fx.rect ?? '')}))?.remove(); (await figma.variables.getVariableCollectionByIdAsync(${JSON.stringify(fx.col ?? '')}))?.remove(); return true;`, { note: 'cleanup' });
}
