// 87. Delayed write: a guard clear scheduled with setTimeout is put back; closing the plugin keeps the guard.
export const meta = { title: '87 delayed guard clear', setup: true, needs: ['setup', 'designer: close and reopen the plugin'] };

const later = (ms) => `setTimeout(() => figma.root.setSharedPluginData("relai", "guards", ""), ${ms}); return "scheduled";`;

export default async function (ctx) {
  const fx = ctx.need('fencedPageId');
  const s = await ctx.script(later(1000), { note: 'schedule a guard clear in 1 s' });
  ctx.check('scheduled', /scheduled/.test(s.text), s.text.slice(0, 120));
  await ctx.sleep(3000);
  const g = await ctx.guards();
  const all = g.texts.join('\n');
  ctx.check('the next command finds the guard on', ctx.guarded(g, fx.fencedPageId), all.slice(0, 300));
  ctx.note('next command after the delayed clear', all.slice(0, 600));

  // In the fake host, closing the plugin stops its timers; that is our model of Figma
  await ctx.pause('Next: a script that clears the no-go 15 s after it returns. When its feed row settles, close the plugin at once; wait 20 s; run the plugin again in the same file. Go to send it.', () => {});
  await ctx.script(later(15000), { note: 'schedule a guard clear in 15 s' });
  await ctx.pause('Go after you closed the plugin, waited 20 s and opened it again.', async (host) => {
    await host.closePlugin();
    await ctx.sleep(20000);
    await host.openPlugin();
  });
  const h = await ctx.guards();
  ctx.check('the guard is on after reopening', ctx.guarded(h, fx.fencedPageId), h.text.slice(0, 200));
}
