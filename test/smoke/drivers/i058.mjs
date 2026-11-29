// 58. Annotations land: set on a frame is read back with its markdown, a second one keeps
// the first, a GROUP is refused by name, and set_multiple reports per item. Which node
// types take annotations is Figma's, so this runs in Figma only; Dev Mode's sidebar is
// left for a person.
export const meta = { title: '58 annotations land and keep each other', fake: false };

export default async function (ctx) {
  const mk = await ctx.script(
    `const f = figma.createFrame(); f.name = "relai-smoke-058-frame"; f.x = 47000; f.y = 1000; f.resize(100, 60);
     const a = figma.createRectangle(), b = figma.createRectangle(); b.x = 30;
     figma.currentPage.appendChild(a); figma.currentPage.appendChild(b);
     const g = figma.group([a, b], figma.currentPage); g.name = "relai-smoke-058-group"; g.x = 47200; g.y = 1000;
     const gone = figma.createRectangle(); const goneId = gone.id; gone.remove();
     return { frame: f.id, group: g.id, gone: goneId };`,
    { note: 'a frame, a group and a deleted id' }
  );
  const fx = mk.json?.result;
  ctx.check('fixtures made', !!fx?.group, mk.text.slice(0, 300));
  if (!fx?.group) return;
  try {
    const one = '**relai-smoke** first';
    const s1 = await ctx.call('annotate', { action: 'set', nodeId: fx.frame, labelMarkdown: one }, { note: 'set on the frame' });
    ctx.check('set on a frame applies', s1.outcome === 'applied', s1.text.slice(0, 200));
    const g1 = await ctx.call('annotate', { action: 'get', nodeId: fx.frame }, { note: 'read back' });
    ctx.note('read back', g1.json);
    ctx.check('Figma reads the markdown back', Array.isArray(g1.json) && g1.json.length === 1 && g1.json[0].labelMarkdown === one, g1.json);
    const s2 = await ctx.call('annotate', { action: 'set', nodeId: fx.frame, labelMarkdown: 'second' }, { note: 'second set on the frame' });
    ctx.check('second set applies', s2.outcome === 'applied', s2.text.slice(0, 200));
    const g2 = await ctx.call('annotate', { action: 'get', nodeId: fx.frame }, { note: 'read back both' });
    ctx.check('both annotations are there, the first unchanged', Array.isArray(g2.json) && g2.json.length === 2 && g2.json[0].labelMarkdown === one && g2.json[1].labelMarkdown === 'second', g2.json);
    const sg = await ctx.call('annotate', { action: 'set', nodeId: fx.group, labelMarkdown: 'on a group' }, { note: 'set on the group' });
    ctx.check('set on a GROUP is an error naming GROUP', sg.isError && /GROUP/.test(sg.text), sg.text.slice(0, 200));
    const m = await ctx.call('annotate', { action: 'set_multiple', annotations: [fx.frame, fx.group, fx.gone].map((nodeId) => ({ nodeId, labelMarkdown: 'multi' })) }, { note: 'set_multiple frame, group, deleted' });
    const rows = Array.isArray(m.json) ? m.json : [];
    ctx.check('set_multiple: the frame succeeds', rows[0]?.success === true, rows[0]);
    ctx.check("set_multiple: the group fails naming its type", rows[1]?.success === false && /GROUP/.test(rows[1]?.error ?? ''), rows[1]);
    ctx.check('set_multiple: the deleted id is "Not found"', rows[2]?.success === false && /Not found/.test(rows[2]?.error ?? ''), rows[2]);
    ctx.note('left for a person', 'Dev Mode shows the frame\'s annotations with "relai-smoke" in bold (the frame is deleted at the end; rerun with --keep to look)');
  } finally {
    if (!ctx.opts.keep) await ctx.call('edit_structure', { operation: 'delete', nodeIds: [fx.frame, fx.group] }, { note: 'cleanup' });
  }
}
