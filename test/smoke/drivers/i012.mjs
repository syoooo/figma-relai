// 12. A node deleted in Figma: set_properties on its id says "has been deleted" and suggests a re-read.
export const meta = { title: '12 a deleted node', needs: ['designer: delete one rectangle on the canvas'] };

export default async function (ctx) {
  const f = await ctx.call('create_node', { type: 'rectangle', x: 41900, y: 0, width: 30, height: 30, name: 'relai-smoke-12' }, { note: 'rectangle' });
  const id = f.json?.id;
  await ctx.pause('Delete the rectangle "relai-smoke-12" on the canvas (select it, press Delete). Then go.', async (host) => {
    host.file().nodes.get(id).remove();
  });
  const r = await ctx.call('set_properties', { nodeIds: [id], properties: { opacity: 0.5 } }, { note: 'write to the deleted node' });
  ctx.check('refused as node_not_found, nothing applied', r.code === 'node_not_found' && r.outcome === 'not_applied', { code: r.code, outcome: r.outcome });
  ctx.check('the error says it was deleted or not found, and to re-read', /has been deleted|Node not found/.test(r.text) && /re-read/i.test(r.text), r.text.slice(0, 300));
  ctx.note('wording', /has been deleted/.test(r.text) ? 'has been deleted' : 'not found');
}
