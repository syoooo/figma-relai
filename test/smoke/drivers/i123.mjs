// 123 (0.8.3). A script that changed the canvas asks the agent to look before it finishes:
// one sentence naming what changed, given once and again only after a screenshot. A script
// that only read, or only renamed a variable, gets none.
export const meta = { title: '123 a script that changed the canvas asks for a screenshot once' };

export default async function (ctx) {
  const lookOf = (r) => r.json?.look;
  const read = await ctx.call('execute_figma', { code: `return figma.currentPage.children.map((n) => n.id);` }, { note: 'a script that only reads' });
  ctx.check('a read gets no reminder', lookOf(read) === undefined, read.text.slice(0, 300));

  const v = await ctx.call(
    'execute_figma',
    {
      code: `const c = figma.variables.createVariableCollection("relai-smoke-123");
             const v = figma.variables.createVariable("relai-smoke-123/x", c, "COLOR");
             return { collection: c.id, variable: v.id };`,
    },
    { note: 'a script that only makes variables' }
  );
  ctx.check('a variable-only script gets no reminder', lookOf(v) === undefined, v.text.slice(0, 300));

  const make = `const r = figma.createRectangle(); r.name = "relai-smoke-123"; r.x = 53000; return r.id;`;
  const first = await ctx.call('execute_figma', { code: make }, { note: 'make a rectangle' });
  const id = first.json?.result;
  ctx.check('the first change names the node in one sentence', typeof lookOf(first) === 'string' && lookOf(first).includes(id) && lookOf(first).split('. ').length === 1, lookOf(first) ?? first.text.slice(0, 300));
  const second = await ctx.call('execute_figma', { code: make }, { note: 'make another' });
  ctx.check('the next change does not repeat it', lookOf(second) === undefined, lookOf(second));
  await ctx.call('screenshot', { nodeId: id }, { note: 'screenshot' });
  const third = await ctx.call('execute_figma', { code: make }, { note: 'make a third after the screenshot' });
  ctx.check('after a screenshot the next change asks again', typeof lookOf(third) === 'string', third.text.slice(0, 300));

  await ctx.script(
    `for (const n of figma.currentPage.findAll((n) => n.name === "relai-smoke-123")) n.remove();
     (await figma.variables.getVariableCollectionByIdAsync(${JSON.stringify(v.json?.result?.collection ?? '')}))?.remove();
     return true;`,
    { note: 'cleanup' }
  );
}
