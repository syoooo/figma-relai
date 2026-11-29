// 55. A fully tokenized component set is not accused of 0%: get_selection_context on a
// COMPONENT_SET whose variants are fully bound reports no coverage metric for the container,
// instead of a zero averaged in from its own dashed frame.
import { select } from '../lib/designer.mjs';

export const meta = { title: '55 a fully bound set is not 0%', needs: ['designer: select a component set'] };

export default async function (ctx) {
  const mk = await ctx.script(
    `const col = figma.variables.createVariableCollection("relai-smoke-55");
     const v = figma.variables.createVariable("smoke55/surface", col, "COLOR");
     v.setValueForMode(col.modes[0].modeId, { r: 0.2, g: 0.4, b: 0.9, a: 1 }); v.scopes = ["ALL_FILLS"];
     const comps = [];
     for (const state of ["Default", "Hover"]) {
       const c = figma.createComponent(); c.name = "State=" + state; c.resize(80, 32);
       c.fills = [figma.variables.setBoundVariableForPaint({ type: "SOLID", color: { r: 0.2, g: 0.4, b: 0.9 } }, "color", v)];
       comps.push(c);
     }
     const set = figma.combineAsVariants(comps, figma.currentPage); set.name = "relai-smoke-55 button"; set.x = 50500;
     return { set: set.id, col: col.id, variants: comps.map((c) => c.id) };`,
    { note: 'a set of two fully bound variants' }
  );
  const fx = mk.json?.result ?? {};
  ctx.check('the set was made', !!fx.set, mk.text.slice(0, 300));
  await ctx.pause('Select the component set "relai-smoke-55 button" (its outline, not a variant). Then go.', (host) => select(host, [fx.set]));
  const r = await ctx.call('get_selection_context', {}, { note: 'selection context on the set' });
  const node = (r.json?.data?.nodes ?? [])[0];
  ctx.check('the selection is the COMPONENT_SET', node?.type === 'COMPONENT_SET', node ?? r.text.slice(0, 300));
  ctx.check('the set has no coverage metric', node && node.tokenCoverage === undefined, node);
  ctx.check('the summary gives no coverage and no 0% warning', !/Token coverage/.test(r.json?.summary ?? '') && !/Token coverage is \d+%/.test(r.text), r.text.slice(0, 400));
  await ctx.pause('Select one of its variants. Then go.', (host) => select(host, [fx.variants?.[0]]));
  const v = await ctx.call('get_selection_context', {}, { note: 'selection context on a variant' });
  ctx.check('a variant on its own reports its full coverage', /Token coverage: 100%/.test(v.json?.summary ?? ''), v.json?.summary);
  await ctx.script(`(await figma.getNodeByIdAsync(${JSON.stringify(fx.set ?? '')}))?.remove(); (await figma.variables.getVariableCollectionByIdAsync(${JSON.stringify(fx.col ?? '')}))?.remove(); return true;`, { note: 'cleanup' });
}
