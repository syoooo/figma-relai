// Remove what the drivers left: relai-smoke-* nodes, the relai-smoke variable collection,
// the fenced page (after the designer lifts its no-go), and put the file law back if it changed.
export const meta = { title: 'teardown', fake: false, needs: ['designer: lift the no-go on relai-smoke-fenced'] };

export default async function (ctx) {
  const fx = ctx.fx();
  await ctx.pause('In the panel, lift the no-go on "relai-smoke-fenced" (the agent cannot). Go after.');
  const r = await ctx.script(
    `let nodes = 0;
     for (const p of figma.root.children) { await p.loadAsync(); for (const n of p.findAll((x) => x.name.startsWith("relai-smoke-"))) { if (!n.removed) { n.remove(); nodes++; } } }
     const page = figma.root.children.find((p) => p.name === "relai-smoke-fenced");
     let pageRemoved = false;
     if (page && figma.currentPage !== page) { page.remove(); pageRemoved = true; }
     let vars = 0;
     for (const c of await figma.variables.getLocalVariableCollectionsAsync()) if (c.name === "relai-smoke") { vars += c.variableIds.length; c.remove(); }
     return { nodes, pageRemoved, vars };`,
    { note: 'sweep relai-smoke-*', timeoutMs: 120000 }
  );
  ctx.check('swept', r.outcome === 'applied', r.text.slice(0, 300));
  if (fx.lawBackup) { // put the law back: a kit pull or a promoted memo can have changed it
    const backup = JSON.parse(fx.lawBackup), keep = new Set(backup.precedents.map((p) => p.id));
    const cur = JSON.parse((await ctx.call('manage_conventions', { action: 'get' }, { note: 'law before restore' })).text);
    for (const p of cur.precedents || []) if (!keep.has(p.id)) await ctx.call('manage_conventions', { action: 'remove_precedent', id: p.id }, { note: `remove ${p.id}` });
    if (cur.content !== backup.content) await ctx.call('manage_conventions', { action: 'set', content: backup.content ?? '' }, { note: 'statutes back' });
  }
  const law = await ctx.call('manage_conventions', { action: 'get' }, { note: 'law now' });
  ctx.check('the file law is what setup backed up', !fx.lawBackup || law.text === fx.lawBackup, { now: law.text.slice(0, 200), backup: String(fx.lawBackup).slice(0, 200) });
  const g = await ctx.guards();
  ctx.check('no no-go left on a relai-smoke page', !(g.json?.pages ?? []).some((p) => p.guarded && /relai-smoke/.test(p.name)), g.text.slice(0, 200));
}
