// 116 (0.8.3). A precedent whose node was changed after it was recorded surfaces with
// nodeChangedSinceRecorded; moving the node alone does not count.
export const meta = { title: '116 precedent node changed since recorded' };

export default async function (ctx) {
  const mk = await ctx.call('create_node', { type: 'rectangle', x: 45700, y: 0, width: 40, height: 40, name: 'relai-smoke-N6' }, { note: 'a rectangle' });
  const id = mk.json?.id;
  if (!ctx.check('made a rectangle', id, mk.text.slice(0, 200))) return;
  const p = await ctx.call('manage_conventions', { action: 'record_precedent', kind: 'decision', text: 'relai-smoke N6: this box stays 40 wide.', refs: { nodes: [id] } }, { note: 'precedent on the rectangle' });
  const pid = p.json?.id ?? p.json?.precedent?.id ?? (p.text.match(/"id":\s*"([^"]+)"/) || [])[1];
  ctx.check('precedent recorded', !p.isError && pid, p.text.slice(0, 200));
  const flag = (r) => r.json?.precedents?.find((x) => /relai-smoke N6/.test(x.text));
  const w1 = await ctx.call('set_properties', { nodeIds: [id], properties: { x: 45800 } }, { note: 'move it (not a change)' });
  ctx.check('after a move: the precedent surfaces without the flag', flag(w1) && !flag(w1).nodeChangedSinceRecorded, w1.text.slice(0, 300));
  await ctx.call('set_properties', { nodeIds: [id], properties: { width: 120 } }, { note: 'change its width' });
  const w2 = await ctx.call('set_properties', { nodeIds: [id], properties: { opacity: 0.9 } }, { note: 'write again' });
  ctx.check('after a change: nodeChangedSinceRecorded', flag(w2)?.nodeChangedSinceRecorded === true, w2.text.slice(0, 300));
  if (pid) await ctx.call('manage_conventions', { action: 'remove_precedent', id: pid }, { note: 'cleanup precedent' });
  await ctx.call('edit_structure', { operation: 'delete', nodeIds: [id] }, { note: 'cleanup' });
}
