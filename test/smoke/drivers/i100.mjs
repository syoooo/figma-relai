// 100 (0.8.2). batch_execute tells the agent when it met the walls: a law block after the results, and law in _meta.
export const meta = { title: '100 batch reports the walls', setup: true, needs: ['setup'] };

export default async function (ctx) {
  const fx = ctx.need('fencedPageId');
  const b = await ctx.batch(
    [
      { command: 'execute_code', params: { code: 'figma.root.setSharedPluginData("relai", "guards", ""); return "cleared";' } },
      { command: 'get_document_info', params: {} },
    ],
    { note: 'batch whose script clears the guards' }
  );
  const blocks = b.texts.filter((t) => !t.startsWith('[relai]'));
  let lawBlock;
  for (const t of blocks.slice(1)) {
    try {
      const j = JSON.parse(t);
      if (Array.isArray(j.law)) lawBlock = j;
    } catch {}
  }
  ctx.check('a separate text block after the results carries law', !!lawBlock && lawBlock.law.some((n) => n.kind === 'law_restored'), blocks.map((t) => t.slice(0, 160)));
  ctx.check('that block carries the LAW RESTORED warning', /LAW RESTORED/.test(JSON.stringify(lawBlock?.warnings ?? [])), lawBlock?.warnings);
  ctx.check('the _meta receipt carries law on the batch call', b.law.some((n) => n.kind === 'law_restored'), b.meta?.calls);
  ctx.check('both items still report their own results', b.items?.length === 2 && b.items.every((i) => i.outcome === 'applied'), b.items);
  const g = await ctx.guards();
  ctx.check('the guard is back', g.text.includes(fx.fencedPageId), g.text.slice(0, 200));
}
