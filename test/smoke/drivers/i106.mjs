// 106 (0.8.2). create_node colors rectangles, ellipses, polygons and stars.
export const meta = { title: '106 four shapes take fillColor and strokeColor' };

export default async function (ctx) {
  const ids = [];
  for (const [i, type] of ['rectangle', 'ellipse', 'polygon', 'star'].entries()) {
    const r = await ctx.call('create_node', { type, x: 45000 + i * 100, y: 0, width: 80, height: 80, name: `relai-smoke-106-${type}`, fillColor: { r: 1, g: 0, b: 0 }, strokeColor: { r: 0, g: 0, b: 1 } }, { note: type });
    ids.push(r.json?.id);
  }
  const plain = await ctx.call('create_node', { type: 'rectangle', x: 45400, y: 0, width: 80, height: 80, name: 'relai-smoke-106-plain' }, { note: 'plain rectangle' });
  ids.push(plain.json?.id);
  const p = await ctx.script(
    `const out = {};
     for (const id of ${JSON.stringify(ids)}) { const n = await figma.getNodeByIdAsync(id); if (!n) continue;
       const c = (ps) => ps.filter((x) => x.type === "SOLID").map((x) => [x.color.r, x.color.g, x.color.b].map((v) => Math.round(v * 255)).join(","));
       out[n.name] = { fills: c(n.fills), strokes: c(n.strokes) }; }
     return out;`,
    { note: 'read paints' }
  );
  const got = p.json?.result ?? {};
  for (const type of ['rectangle', 'ellipse', 'polygon', 'star']) {
    const g = got[`relai-smoke-106-${type}`];
    ctx.check(`${type}: fill red, stroke blue`, g?.fills?.[0] === '255,0,0' && g?.strokes?.[0] === '0,0,255', g);
  }
  const pl = got['relai-smoke-106-plain'];
  ctx.check('plain rectangle keeps the default grey fill, no stroke', pl?.fills?.[0] === '217,217,217' && pl?.strokes?.length === 0, pl);
  await ctx.call('edit_structure', { operation: 'delete', nodeIds: ids.filter(Boolean) }, { note: 'cleanup' });
}
