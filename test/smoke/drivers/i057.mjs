// 57. search_nodes with a parentId whose subtree lacks the match returns nothing; without parentId it finds it.
export const meta = { title: '57 a scoped search stays in scope' };

export default async function (ctx) {
  const a = await ctx.call('create_node', { type: 'frame', x: 43400, y: 0, width: 100, height: 100, name: 'relai-smoke-57-a' }, { note: 'frame a' });
  const b = await ctx.call('create_node', { type: 'frame', x: 43600, y: 0, width: 100, height: 100, name: 'relai-smoke-57-b' }, { note: 'frame b' });
  await ctx.call('create_node', { type: 'rectangle', parentId: b.json?.id, width: 10, height: 10, name: 'relai-smoke-57-needle' }, { note: 'the match, inside b' });
  const scoped = await ctx.call('search_nodes', { query: 'relai-smoke-57-needle', parentId: a.json?.id }, { note: 'search under a' });
  const hits = (r) => (r.json?.data?.matches ?? []).filter((m) => m.name === 'relai-smoke-57-needle').length;
  ctx.check('the search under a finds nothing', !scoped.isError && hits(scoped) === 0, scoped.text.slice(0, 400));
  const wide = await ctx.call('search_nodes', { query: 'relai-smoke-57-needle' }, { note: 'search without parentId' });
  ctx.check('the same query without parentId finds it', !wide.isError && hits(wide) >= 1, wide.text.slice(0, 400));
  const under = await ctx.call('search_nodes', { query: 'relai-smoke-57-needle', parentId: b.json?.id }, { note: 'search under b' });
  ctx.check('the search under b finds it', !under.isError && hits(under) >= 1, under.text.slice(0, 400));
  await ctx.script(`for (const id of ${JSON.stringify([a.json?.id, b.json?.id])}) (await figma.getNodeByIdAsync(id ?? ''))?.remove(); return true;`, { note: 'cleanup' });
}
