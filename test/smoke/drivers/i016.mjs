// 16. set_overrides between two instances of different variants: the target really
// changes (variant and a text property), read back with get_props. What a variant
// override means is Figma's, so it is checked in Figma only.
export const meta = { title: '16 set_overrides across variants', fake: false };

export default async function (ctx) {
  const mk = await ctx.script(
    `await figma.loadFontAsync({ family: "Inter", style: "Regular" });
     const make = (size, w) => {
       const c = figma.createComponent();
       c.name = "Size=" + size;
       c.resize(w, 40);
       const t = figma.createText();
       t.name = "label";
       t.characters = size;
       c.appendChild(t);
       return c;
     };
     const small = make("Small", 80), large = make("Large", 160);
     const set = figma.combineAsVariants([small, large], figma.currentPage);
     set.name = "relai-smoke-016-set";
     set.x = 47000; set.y = 0;
     const key = set.addComponentProperty("Label", "TEXT", "default");
     for (const v of set.children) v.findOne((n) => n.name === "label").componentPropertyReferences = { characters: key };
     const src = large.createInstance(); src.name = "relai-smoke-016-source"; src.x = 47000; src.y = 200;
     const dst = small.createInstance(); dst.name = "relai-smoke-016-target"; dst.x = 47200; dst.y = 200;
     src.setProperties({ [key]: "copied over" });
     return { setId: set.id, smallId: small.id, largeId: large.id, src: src.id, dst: dst.id, key };`,
    { note: 'make a two-variant set with a text property and two instances' }
  );
  const fx = mk.json?.result;
  ctx.check('the set and the two instances were made', !!fx?.dst, mk.text.slice(0, 300));
  if (!fx?.dst) return;
  try {
    const before = await ctx.call('manage_components', { action: 'get_props', nodeId: fx.dst }, { note: 'target props before' });
    ctx.note('target before', before.json);
    const o = await ctx.call('manage_components', { action: 'set_overrides', sourceInstanceId: fx.src, targetNodeIds: [fx.dst] }, { note: 'set_overrides large → small' });
    ctx.check('set_overrides reports the target as done', o.json?.results?.[0]?.success === true, o.text.slice(0, 300));
    ctx.check('and names the variant and the text property it copied', ['Size', fx.key].every((k) => o.json?.appliedProperties?.includes(k)), o.json?.appliedProperties);
    const after = await ctx.call('manage_components', { action: 'get_props', nodeId: fx.dst }, { note: 'target props after' });
    ctx.note('target after', after.json);
    const props = after.json; // an instance answers with its componentProperties
    const val = (k) => props?.[k]?.value;
    ctx.check('get_props: the target is now Size=Large', val('Size') === 'Large', props);
    ctx.check('get_props: the target carries the copied label', val(fx.key) === 'copied over', props);
    const main = await ctx.script(`const n = await figma.getNodeByIdAsync(${JSON.stringify(fx.dst)}); const m = await n.getMainComponentAsync(); return { main: m && m.id, width: n.width, label: n.findOne((x) => x.name === "label").characters };`, { note: 'target on the canvas' });
    const m = main.json?.result;
    ctx.check('on the canvas the target swapped to the Large variant and shows the label', m?.main === fx.largeId && m?.width === 160 && m?.label === 'copied over', m ?? main.text.slice(0, 200));
  } finally {
    await ctx.script(`for (const id of ${JSON.stringify([fx.src, fx.dst, fx.setId])}) { const n = await figma.getNodeByIdAsync(id); if (n && !n.removed) n.remove(); } return true;`, { note: 'cleanup' });
  }
}
