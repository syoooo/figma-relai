// 56. Dimension stability on a page of icon-font ligatures: they are counted in
// iconGlyphsExcluded and fixedText carries only boxes that can really clip. The icon fonts
// are ones Figma serves itself, so the driver also runs in Figma.
export const meta = { title: '56 icon glyphs are not clip risks' };

export default async function (ctx) {
  const mk = await ctx.script(
    `const f = figma.createFrame(); f.name = "relai-smoke-56"; f.x = 47200; f.layoutMode = "HORIZONTAL";
     const fonts = [["Material Icons", "Regular", "home"], ["Material Symbols Outlined", "Regular", "search"], ["Material Symbols Rounded", "Regular", "settings"], ["Inter", "Regular", "A label that cannot grow"]];
     const ids = [];
     for (const [family, style, text] of fonts) {
       const t = figma.createText();
       try { await figma.loadFontAsync({ family, style }); t.fontName = { family, style }; } catch (e) { return { error: "font " + family + ": " + e.message }; }
       t.characters = text; t.name = "relai-smoke-56 " + family; t.textAutoResize = "NONE"; t.resize(24, 24); f.appendChild(t); ids.push(t.id);
     }
     return { frame: f.id, ids };`,
    { note: 'three icon-font glyphs and one fixed label in an auto-layout row' }
  );
  const fx = mk.json?.result ?? {};
  ctx.check('the row was made', !!fx.frame, mk.text.slice(0, 300));
  const dim = await ctx.batch([{ command: 'audit_dimension_stability', params: { nodeId: fx.frame } }], { note: 'dimension stability on the row' });
  const out = (Array.isArray(dim.json) ? dim.json[0]?.result : null) ?? {};
  ctx.check('the three glyphs land in iconGlyphsExcluded', out.iconGlyphsExcluded === 3, out);
  ctx.check('fixedText carries only the label', out.fixedTextCount === 1 && out.fixedText?.[0]?.node === 'relai-smoke-56 Inter', out.fixedText);
  const v = await ctx.call('validate_design_rules', { nodeId: fx.frame }, { note: 'validate_design_rules on the row' });
  const grow = (v.json?.data?.results ?? []).find((r) => r.rule === 'text_can_grow');
  ctx.check('text_can_grow names the label and no glyph', !!grow && /relai-smoke-56 Inter/.test(grow.message) && !/Material/.test(grow.message), grow);
  await ctx.script(`(await figma.getNodeByIdAsync(${JSON.stringify(fx.frame ?? '')}))?.remove(); return true;`, { note: 'cleanup' });
}
