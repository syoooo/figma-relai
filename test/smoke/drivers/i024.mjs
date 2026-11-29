// 24. analyze_design tokens on a node with a near-token colour and an unbound radius: both
// findings name a variable of the right scope; tokenize fix:true binds them and a re-scan is clean.
export const meta = { title: '24 token audit and tokenize' };

export default async function (ctx) {
  const mk = await ctx.script(
    `const c = figma.variables.createVariableCollection("relai-smoke-24");
     const m = c.modes[0].modeId;
     const red = figma.variables.createVariable("smoke24/brand-red", c, "COLOR");
     red.setValueForMode(m, { r: 0.9, g: 0.2, b: 0.2, a: 1 }); red.scopes = ["ALL_FILLS"];
     const rad = figma.variables.createVariable("smoke24/radius-md", c, "FLOAT");
     rad.setValueForMode(m, 8); rad.scopes = ["CORNER_RADIUS"];
     const r = figma.createRectangle(); r.name = "relai-smoke-24"; r.x = 46300;
     r.fills = [{ type: "SOLID", color: { r: 0.905, g: 0.205, b: 0.198 } }]; r.cornerRadius = 8;
     return { col: c.id, red: red.id, rad: rad.id, rect: r.id };`,
    { note: 'two scoped variables and a drifting rectangle' }
  );
  const fx = mk.json?.result ?? {};
  const scan = await ctx.call('analyze_design', { aspect: 'tokens', nodeId: fx.rect }, { note: 'token audit' });
  const s = JSON.stringify(scan.json ?? {});
  ctx.check('the colour finding names the colour variable', s.includes('smoke24/brand-red'), s.slice(0, 600));
  ctx.check('the radius finding names the radius variable', s.includes('smoke24/radius-md'), s.slice(0, 600));
  const fix = await ctx.call('manage_variables', { action: 'tokenize', nodeId: fx.rect, fix: true }, { note: 'tokenize fix:true' });
  ctx.check('tokenize binds both', !fix.isError && /"fixed":\s*2/.test(fix.text), fix.text.slice(0, 400));
  const bound = await ctx.script(
    `const n = await figma.getNodeByIdAsync(${JSON.stringify(fx.rect)}); return { fill: n.fills[0].boundVariables?.color?.id ?? null, radius: n.boundVariables?.topLeftRadius?.id ?? n.boundVariables?.cornerRadius?.id ?? null };`,
    { note: 'bindings after' }
  );
  ctx.check('the fill and the radius are bound to those variables', bound.json?.result?.fill === fx.red && bound.json?.result?.radius === fx.rad, bound.json?.result);
  const again = await ctx.call('analyze_design', { aspect: 'tokens', nodeId: fx.rect }, { note: 'token audit after tokenize' });
  ctx.check('a re-scan is clean', !JSON.stringify(again.json ?? {}).includes('smoke24/') && /"matched":\s*0|no hardcoded|0 hardcoded/i.test(again.text), again.text.slice(0, 400));
  await ctx.script(`(await figma.getNodeByIdAsync(${JSON.stringify(fx.rect ?? '')}))?.remove(); (await figma.variables.getVariableCollectionByIdAsync(${JSON.stringify(fx.col ?? '')}))?.remove(); return true;`, { note: 'cleanup' });
}
