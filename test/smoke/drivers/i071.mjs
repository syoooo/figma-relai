// 71 (0.8.0). Per-call room: with two files open, writes that name each file's room land
// in that file, and the session's default room does not move.
export const meta = { title: '71 per-call room', files: ['a', 'b'] };

const where = (ctx, name, which) =>
  ctx.script(`return figma.currentPage.findAll((n) => n.name === ${JSON.stringify(name)}).length;`, { target: which, note: `count ${name} in ${which === 'b' ? 'B' : 'A'}` });

export default async function (ctx) {
  const j = await ctx.call('join_room', { room: ctx.target.room }, { target: false, note: 'default room: the first file' });
  ctx.check('joined the first file', !j.isError && j.text.includes(`"${ctx.target.file}"`), j.text.slice(0, 200));
  const ids = { a: [], b: [] };
  for (const [i, which] of ['b', 'a', 'b', 'a'].entries()) {
    const r = await ctx.call('create_node', { type: 'rectangle', x: 45200 + i * 30, y: 0, width: 20, height: 20, name: `relai-smoke-71-${which}` }, { target: which === 'b' ? 'b' : true, note: `write ${i + 1} to ${which.toUpperCase()}` });
    if (r.json?.id) ids[which].push(r.json.id);
    ctx.check(`write ${i + 1} (room of ${which.toUpperCase()}) applies in that file`, r.outcome === 'applied' && r.meta?.target?.room === (which === 'b' ? ctx.target.roomB : ctx.target.room), { code: r.code, target: r.meta?.target });
  }
  const aHasA = await where(ctx, 'relai-smoke-71-a', true);
  const aHasB = await where(ctx, 'relai-smoke-71-b', true);
  const bHasB = await where(ctx, 'relai-smoke-71-b', 'b');
  const bHasA = await where(ctx, 'relai-smoke-71-a', 'b');
  const n = (r) => r.json?.result;
  ctx.check('each file has only its own two rectangles', n(aHasA) === 2 && n(aHasB) === 0 && n(bHasB) === 2 && n(bHasA) === 0, { aHasA: n(aHasA), aHasB: n(aHasB), bHasB: n(bHasB), bHasA: n(bHasA) });
  const d = await ctx.call('get_document_overview', {}, { target: false, note: 'a call with no room' });
  ctx.check('the default room is still the first file', !d.isError && d.meta?.target?.file === ctx.target.file, d.meta?.target);
  await ctx.look('Both panels light their AGENT lamp.', async (host) => {
    const lamp = (w) => host.panel(w).do(() => document.getElementById('agentLamp').className);
    const a = await lamp('a');
    const b = await lamp('b');
    return { ok: /\bon\b/.test(a) && /\bon\b/.test(b), detail: { a, b } };
  });
  if (ids.a.length) await ctx.call('edit_structure', { operation: 'delete', nodeIds: ids.a }, { note: 'cleanup A' });
  if (ids.b.length) await ctx.call('edit_structure', { operation: 'delete', nodeIds: ids.b }, { target: 'b', note: 'cleanup B' });
}
