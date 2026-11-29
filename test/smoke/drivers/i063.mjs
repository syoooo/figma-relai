// 63 (0.7.11). execute_figma returns plain rows whole, nodes as summaries, and a style as its fields.
export const meta = { title: '63 rows whole, nodes as summaries', needs: ['a selected node'] };

export default async function (ctx) {
  const row = await ctx.script('return { id: "1:2", type: "FRAME", parent: "0:1", extra: 42 };', { note: 'a row shaped like a node' });
  const r = row.json?.result;
  ctx.check('a row shaped like a node keeps extra', r?.extra === 42 && r?.parent === '0:1', row.text.slice(0, 200));

  const mk = await ctx.call('create_node', { type: 'rectangle', x: 45100, y: 0, width: 30, height: 30, name: 'relai-smoke-63' }, { note: 'a node to select' });
  const id = mk.json?.id;
  await ctx.pause(`Select the rectangle "relai-smoke-63" (${id}) on the canvas. Then go.`, async (host) => {
    const { select } = await import('../lib/designer.mjs');
    await select(host, [id]);
  });
  const sel = await ctx.script('return figma.currentPage.selection[0];', { note: 'the selected node' });
  const s = sel.json?.result;
  ctx.check('a node comes back as a summary', s?.id === id && s?.type === 'RECTANGLE' && s?.name === 'relai-smoke-63' && !('parent' in s) && !('removed' in s) && Array.isArray(s.fills), sel.text.slice(0, 300));

  const st = await ctx.script(
    'const s = figma.createPaintStyle(); s.name = "relai-smoke-63-style"; s.paints = [{ type: "SOLID", color: { r: 1, g: 0, b: 0 } }]; return s;',
    { note: 'a paint style' }
  );
  const p = st.json?.result;
  ctx.check('a paint style comes back with its fields, not as a node summary', p?.name === 'relai-smoke-63-style' && Array.isArray(p?.paints) && p?.type === 'PAINT', st.text.slice(0, 300));
  await ctx.script(`(await figma.getLocalPaintStylesAsync()).filter((s) => s.name === "relai-smoke-63-style").forEach((s) => s.remove()); (await figma.getNodeByIdAsync(${JSON.stringify(id)}))?.remove(); return true;`, { note: 'cleanup' });
}
