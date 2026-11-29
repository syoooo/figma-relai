// 17. set_text on a text whose font is not installed: the font loader substitutes a fallback and the write succeeds.
export const meta = { title: '17 missing font falls back', needs: ['designer: a text node in a font this machine does not have'] };

export default async function (ctx) {
  const mk = await ctx.call('create_node', { type: 'text', x: 45300, y: 0, text: 'relai-smoke 17 before', name: 'relai-smoke-17' }, { note: 'text node' });
  const id = mk.json?.id;
  await ctx.pause('Set the text "relai-smoke-17" to a font this machine does not have (it shows the missing-font warning). Then go.', async (host) => {
    // The file was made on a machine with the font; this one lacks it
    host.file().missingFonts.add('Relai Missing Sans|Regular');
    host.file().nodes.get(id).fontName = { family: 'Relai Missing Sans', style: 'Regular' };
  });
  const before = await ctx.script(`const n = await figma.getNodeByIdAsync(${JSON.stringify(id)}); return { font: n.fontName, missing: n.hasMissingFont };`, { note: 'font before' });
  ctx.check('the text is in a missing font', before.json?.result?.missing === true, before.json?.result);
  const r = await ctx.call('set_text', { nodeId: id, text: 'relai-smoke 17 after' }, { note: 'set_text on the missing font' });
  ctx.check('the write succeeds', !r.isError && r.outcome === 'applied', { code: r.code, text: r.text.slice(0, 300) });
  const after = await ctx.script(`const n = await figma.getNodeByIdAsync(${JSON.stringify(id)}); return { text: n.characters, font: n.fontName };`, { note: 'text after' });
  ctx.check('the text changed and its font is a loadable fallback', after.json?.result?.text === 'relai-smoke 17 after' && after.json?.result?.font?.family !== 'Relai Missing Sans', after.json?.result);
  await ctx.script(`(await figma.getNodeByIdAsync(${JSON.stringify(id ?? '')}))?.remove(); return true;`, { note: 'cleanup' });
}
