// 120 (0.8.3). Too little to measure is not a score: analyze_design overall on a frame with
// two filled rectangles leaves color out with "only N … in scope", and the scores carry
// scoringVersion 3.
export const meta = { title: '120 a category with fewer than 5 things to measure is not scored' };

export default async function (ctx) {
  const f = await ctx.call('create_node', { type: 'frame', x: 46800, y: 0, width: 120, height: 40, name: 'relai-smoke-120' }, { note: 'a frame' });
  const frameId = f.json?.id;
  for (const i of [0, 1]) {
    await ctx.call('create_node', { type: 'rectangle', parentId: frameId, x: i * 50, y: 0, width: 40, height: 40, name: `relai-smoke-120-${i}` }, { note: `rectangle ${i}` });
  }
  const r = await ctx.call('analyze_design', { aspect: 'overall', nodeId: frameId }, { note: 'overall on the frame' });
  const d = r.json?.data ?? {};
  const color = (d.notScored ?? []).find((x) => x.category === 'color');
  ctx.note('overall', { score: d.score, notScored: d.notScored, version: d.scoringVersion });
  ctx.check('color is not scored, saying how few there were', /^only \d+ fills? or strokes? in scope; a score needs at least 5$/.test(color?.reason ?? ''), d.notScored ?? r.text.slice(0, 400));
  ctx.check('the health score is version 3', d.scoringVersion === 3, d.scoringVersion);
  const ready = await ctx.call('analyze_design', { aspect: 'readiness' }, { note: 'readiness' });
  ctx.check('readiness is version 3', /"scoringVersion":\s*3\b/.test(ready.text), ready.text.slice(0, 300));
  await ctx.call('edit_structure', { operation: 'delete', nodeIds: [frameId] }, { note: 'cleanup' });
}
