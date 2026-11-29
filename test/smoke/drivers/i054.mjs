// 54. A broken component set does not kill a whole-file audit. Which sets Figma calls
// broken, and how its getters throw, is Figma's: the driver uses an instance named
// "smoke-fixture-broken" if the file has one (its set may sit on no page at all; the
// name keeps teardown's relai-smoke-* sweep off it), else tries to make a set with two
// variants of the same values, and first proves that the instance really throws.
export const meta = { title: '54 a broken component set does not stop the audit', fake: false };

export default async function (ctx) {
  const mk = await ctx.script(
    `await figma.loadAllPagesAsync();
     const probe = (inst) => { try { void inst.componentProperties; return false; } catch (e) { return String(e.message || e); } };
     let made = [];
     let inst = figma.root.findAll((n) => n.type === "INSTANCE" && n.name === "smoke-fixture-broken")[0];
     if (!inst) {
       const a = figma.createComponent(); a.name = "State=On"; a.resize(40, 40);
       const b = figma.createComponent(); b.name = "State=On"; b.resize(40, 40);
       const set = figma.combineAsVariants([a, b], figma.currentPage);
       set.name = "relai-smoke-054-set"; set.x = 47000; set.y = 800;
       inst = a.createInstance(); inst.name = "relai-smoke-054-instance"; inst.x = 47200; inst.y = 800;
       made = [inst.id, set.id];
     }
     return { instance: inst.id, page: inst.parent && inst.parent.type, made, throws: probe(inst) };`,
    { note: 'find or make an instance of a broken set' }
  );
  const fx = mk.json?.result;
  ctx.note('fixture', fx);
  try {
    ctx.check('an instance of a set whose componentProperties throws is in the file', !!fx?.throws, fx ?? mk.text.slice(0, 300));
    if (!fx?.throws) return;
    const pages = await ctx.script('return figma.root.children.map((p) => p.id);', { note: 'all pages' });
    const a = await ctx.call('analyze_design', { aspect: 'token_debt', pageIds: pages.json?.result }, { note: 'whole-file token_debt audit', timeoutMs: 600000 });
    ctx.check('the whole-file audit completes', !a.isError && a.outcome === 'applied', { code: a.code, text: a.text.slice(0, 300) });
    ctx.check('and walked the instances', (a.json?.data?.instancesScanned ?? 0) >= 1, a.json?.data?.instancesScanned);
    ctx.note('audit summary', a.json?.summary);
    // The checklist says it counts what it skipped: the plugin counts them; look for it in the answer
    ctx.check('and says how many instances it skipped', /skipp/i.test(a.text), a.text.slice(0, 600));
  } finally {
    if (fx?.made?.length) await ctx.script(`for (const id of ${JSON.stringify(fx.made)}) { const n = await figma.getNodeByIdAsync(id); if (n && !n.removed) n.remove(); } return true;`, { note: 'cleanup' });
  }
}
