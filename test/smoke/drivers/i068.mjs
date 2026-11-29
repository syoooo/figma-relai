// 68 (0.8.0). Stop in a batch and at an approval card: a 30-command batch stopped midway
// has applied items, skipped ones cancelled / not_applied, and the call is marked
// partial (its receipt says so; the checklist calls this the top level); at
// the card Deny is denied_by_designer and Stop is cancelled, both not_applied with the
// canvas unchanged. Leaving the card 120 s is i068t (full tier).
import { answerCard, setDial, stop, waitForCard } from '../lib/designer.mjs';

export const meta = { title: '68 Stop in a batch and at an approval card' };

export default async function (ctx) {
  await ctx.pause('Set the dial to OPEN. Next: a 30-command batch; press Stop about halfway. Go.', (host) => setDial(host, 'open'));
  await ctx.arm('Press Stop about halfway through the batch.', async (host) => {
    await host.panel().waitFor(() => [...document.querySelectorAll('#feed .feed-entry')].some((e) => /batch_execute/.test(e.textContent) && e.querySelector('.st.running')), { timeout: 10000, label: 'batch running' });
    await ctx.sleep(700);
    await stop(host);
  });
  const cmds = Array.from({ length: 30 }, (_, i) => ({ command: 'create_rectangle', params: { x: 46400 + i * 12, y: 0, width: 10, height: 10, name: 'relai-smoke-68' } }));
  const b = await ctx.batch(cmds, { note: '30 commands, Stop midway' });
  await ctx.settle();
  const items = b.items ?? [];
  const applied = items.filter((x) => x.outcome === 'applied').length;
  const skipped = items.filter((x) => x.code === 'cancelled' && x.outcome === 'not_applied').length;
  ctx.note('batch items', { applied, skipped, n: items.length, top: b.outcome });
  ctx.check('written items applied, skipped items cancelled / not_applied, the call is marked partial', applied > 0 && skipped > 0 && applied + skipped === 30 && b.meta?.partial === true && /partly/.test(b.receipts.join(' ')), { applied, skipped, outcome: b.outcome, partial: b.meta?.partial, receipts: b.receipts });
  const made = await ctx.script('return figma.currentPage.findAll((n) => n.name === "relai-smoke-68").length;', { note: 'rectangles made' });
  ctx.check('the canvas has exactly the applied ones', made.json?.result === applied, { made: made.json?.result, applied });

  await ctx.pause('Set the dial back to RISK. Go.', (host) => setDial(host, 'risk'));
  const v = await ctx.makeVar('relai-smoke-68');
  await ctx.arm('Next card: press Deny. Go to send it.', (host) => answerCard(host, false));
  const d = await ctx.call('manage_variables', { action: 'delete', variableId: v }, { note: 'card: deny' });
  await ctx.arm('Next card: press Stop while the card shows. Go to send it.', async (host) => {
    await waitForCard(host);
    await stop(host);
  });
  const s = await ctx.call('manage_variables', { action: 'delete', variableId: v }, { note: 'card: stop' });
  ctx.check('Deny: denied_by_designer / not_applied', d.code === 'denied_by_designer' && d.outcome === 'not_applied', { code: d.code, outcome: d.outcome });
  ctx.check('Stop at the card: cancelled / not_applied', s.code === 'cancelled' && s.outcome === 'not_applied', { code: s.code, outcome: s.outcome });
  ctx.check('the variable is still there', await ctx.varExists(v));
  await ctx.script('for (const n of figma.currentPage.findAll((n) => n.name === "relai-smoke-68")) n.remove(); return true;', { note: 'cleanup rectangles' });
  await ctx.script(`(await figma.variables.getVariableByIdAsync(${JSON.stringify(v)}))?.remove(); return true;`, { note: 'cleanup variable' });
}
