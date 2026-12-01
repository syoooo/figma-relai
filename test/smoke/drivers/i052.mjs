// 52. Stop is bound to a streak: twenty short serial commands open Stop once and keep it for
// the streak, the history link does not move, and a lone 0.1 s command never arms it.
export const meta = { title: '52 Stop follows a streak', needs: ['designer: watch the activity header'] };

export default async function (ctx) {
  await ctx.pause('Watch the STOP slot in the activity header during the next run. Then go.', (host) =>
    host.panel().do(() => {
      const slot = document.getElementById('haltSlot');
      const hist = document.querySelector('.feed-head-extra .view-link');
      // Measured from the row's right edge: a scrollbar that takes space narrows the whole page
      const fromRight = () => slot.closest('.rule').getBoundingClientRect().right - hist.getBoundingClientRect().left;
      window.__smoke52 = { flips: [], histFromRight: [fromRight()] };
      new MutationObserver(() => {
        window.__smoke52.flips.push({ armed: slot.classList.contains('armed'), at: Date.now() });
        window.__smoke52.histFromRight.push(fromRight());
      }).observe(slot, { attributes: true, attributeFilter: ['class'] });
      return true;
    })
  );
  const t0 = Date.now();
  for (let i = 0; i < 20; i++) await ctx.script('await new Promise((r) => setTimeout(r, 150)); return 1;', { note: `streak ${i + 1}/20` });
  ctx.note('streakMs', Date.now() - t0);
  await ctx.sleep(1200);
  await ctx.look('During the streak STOP opened once and stayed, then closed; the history link stayed put.', async (host) => {
    const s = await host.panel().do(() => window.__smoke52);
    const arms = s.flips.filter((f, i) => f.armed && !s.flips[i - 1]?.armed).length;
    const moved = new Set(s.histFromRight.map((x) => Math.round(x * 10))).size > 1;
    return { ok: arms === 1 && s.flips.at(-1)?.armed === false && !moved, detail: { arms, flips: s.flips.length, histFromRight: [...new Set(s.histFromRight)] } };
  });
  await ctx.pause('Wait a moment, then go (one short command follows).', (host) =>
    host.panel().do(() => {
      window.__smoke52.flips = [];
      return true;
    })
  );
  await ctx.script('await new Promise((r) => setTimeout(r, 100)); return 1;', { note: 'a lone 0.1 s command' });
  await ctx.sleep(1000);
  await ctx.look('The lone short command never armed STOP.', async (host) => {
    const s = await host.panel().do(() => window.__smoke52);
    return { ok: !s.flips.some((f) => f.armed), detail: s.flips };
  });
}
