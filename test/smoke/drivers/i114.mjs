// 114 (0.8.3). A deleted variable is not treated as live. Figma still returns a deleted
// variable by id (measured with 0.8.2); the plugin now tells it apart by the file's
// local list. Whether Figma still behaves that way is what only Figma can say, so this
// first records what getVariableByIdAsync returns, then checks the commands and audits.
export const meta = { title: '114 a deleted variable is not treated as live', fake: false };

export default async function (ctx) {
  const vid = await ctx.makeVar('relai-smoke-N4');
  const fr = await ctx.call('create_node', { type: 'rectangle', x: 47000, y: 1200, width: 40, height: 40, name: 'relai-smoke-N4' }, { note: 'a rectangle' });
  const rid = fr.json?.id;
  const b = await ctx.call('manage_variables', { action: 'bind', nodeId: rid, variableId: vid, property: 'fills/0/color' }, { note: 'bind it while live' });
  ctx.check('a live variable binds', !b.isError, b.text.slice(0, 200));
  const rect2 = await ctx.call('create_node', { type: 'rectangle', x: 47100, y: 1200, width: 40, height: 40, name: 'relai-smoke-N4-b' }, { note: 'a second rectangle' });
  const rid2 = rect2.json?.id;
  const col = await ctx.script(`return (await figma.variables.getVariableByIdAsync(${JSON.stringify(vid)})).variableCollectionId;`, { note: 'its collection' });
  const collectionId = col.json?.result;
  try {
    // A script, not manage_variables delete: at RISK the delete asks, and nobody is there to approve
    const del = await ctx.script(`const v = await figma.variables.getVariableByIdAsync(${JSON.stringify(vid)}); v.remove(); return true;`, { note: 'delete the variable' });
    ctx.check('variable deleted', del.outcome === 'applied', del.text.slice(0, 200));
    const probe = await ctx.script(
      `const v = await figma.variables.getVariableByIdAsync(${JSON.stringify(vid)});
       const local = (await figma.variables.getLocalVariablesAsync()).some((x) => x.id === ${JSON.stringify(vid)});
       return { byId: v ? { name: v.name, remote: v.remote } : null, local };`,
      { note: 'what Figma returns for it now' }
    );
    const p = probe.json?.result;
    ctx.note('Figma after remove()', p);
    ctx.check('Figma: the local list leaves it out', p?.local === false, p);
    ctx.check('Figma: getVariableByIdAsync still returns it (what the plugin assumes; if this fails, Figma changed)', !!p?.byId, p);

    const bind = await ctx.call('manage_variables', { action: 'bind', nodeId: rid2, variableId: vid, property: 'fills/0/color' }, { note: 'bind the deleted variable' });
    ctx.check('binding it is refused as deleted', bind.isError && /was deleted from this file/.test(bind.text), bind.text.slice(0, 300));
    const upd = await ctx.call('manage_variables', { action: 'update', variableId: vid, name: 'relai-smoke-N4-renamed' }, { note: 'update the deleted variable' });
    ctx.check('updating it is refused as deleted', upd.isError && /was deleted/.test(upd.text), upd.text.slice(0, 300));
    const list = await ctx.call('manage_variables', { action: 'list', collectionId }, { note: 'variable list of its collection' });
    ctx.check("its collection's variable list leaves it out", !list.isError && !list.text.includes(vid), list.text.slice(0, 200));
    const prec = await ctx.call('manage_conventions', { action: 'record_precedent', text: 'relai-smoke N4', refs: { tokens: [vid] } }, { note: 'anchor a precedent to it' });
    ctx.check('a precedent is not anchored to it', prec.isError && /deleted from this file/.test(prec.text), prec.text.slice(0, 300));
    const pid = prec.json?.id ?? prec.json?.precedent?.id;
    if (!prec.isError && pid) await ctx.call('manage_conventions', { action: 'remove_precedent', id: pid }, { note: 'cleanup: the precedent that should not be' });
    const gh = await ctx.call('analyze_design', { aspect: 'ghosts' }, { note: 'ghost audit' });
    ctx.note('ghosts', gh.json?.summary);
    ctx.check('the ghost audit reports the rectangle still bound to it', !gh.isError && gh.text.includes(vid) && gh.text.includes(rid), { ghostCount: gh.json?.data?.ghostCount, ghosts: gh.json?.data?.ghosts?.slice(0, 5) });
  } finally {
    await ctx.call('edit_structure', { operation: 'delete', nodeIds: [rid, rid2].filter(Boolean) }, { note: 'cleanup' });
  }
}
