// 61 (0.7.11). diff_nodes checkpoints live in the server session: compare lists the
// change, the node carries no relai.checkpoint plugin data, and after a server restart
// compare says there is no checkpoint in this session.
export const meta = { title: '61 diff_nodes leaves the file alone' };

export default async function (ctx) {
  const mk = await ctx.call('create_node', { type: 'rectangle', x: 45000, y: 0, width: 40, height: 40, name: 'relai-smoke-61' }, { note: 'a rectangle to watch' });
  const id = mk.json?.id;
  if (!ctx.check('made a rectangle', id, mk.text.slice(0, 200))) return;
  const save = await ctx.call('diff_nodes', { nodeIdA: id, checkpoint: 'save' }, { note: 'checkpoint save' });
  ctx.check('checkpoint saved', !save.isError, save.text.slice(0, 200));
  await ctx.call('set_properties', { nodeIds: [id], properties: { opacity: 0.5, width: 80 } }, { note: 'edit the rectangle' });
  const cmp = await ctx.call('diff_nodes', { nodeIdA: id, checkpoint: 'compare' }, { note: 'checkpoint compare' });
  ctx.check('compare lists the differences', !cmp.isError && /opacity/.test(cmp.text) && /width/.test(cmp.text), cmp.text.slice(0, 400));
  const pd = await ctx.script(
    `const n = await figma.getNodeByIdAsync(${JSON.stringify(id)}); return { keys: n.getPluginDataKeys(), checkpoint: n.getPluginData("relai.checkpoint") };`,
    { note: 'plugin data on the node' }
  );
  const out = pd.json?.result;
  ctx.check('the node carries no relai.checkpoint plugin data', out && out.checkpoint === '' && !out.keys.some((k) => /checkpoint/.test(k)), pd.text.slice(0, 200));

  await ctx.restartServer();
  // the plugin finds the new server on its own; wait for it so the cleanup below lands
  let back;
  for (let i = 0; i < 10; i++) {
    back = await ctx.call('get_document_overview', {}, { note: 'plugin back on the new server' });
    if (!back.isError) break;
    await ctx.sleep(2000);
  }
  ctx.check('the plugin is back on the restarted server', !back.isError, back.code);
  const again = await ctx.call('diff_nodes', { nodeIdA: id, checkpoint: 'compare' }, { note: 'compare after a server restart' });
  ctx.check('after a restart: no checkpoint in this server session', /no checkpoint/i.test(again.text) && /server session/.test(again.text), { code: again.code, text: again.text.slice(0, 300) });
  await ctx.call('edit_structure', { operation: 'delete', nodeIds: [id] }, { note: 'cleanup' });
}
