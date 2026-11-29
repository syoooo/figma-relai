// 90. Approval countdown: seconds left, amber at 30, ×N when queued, timed-out row after 120 s.
import { feed, say, waitForCard } from '../lib/designer.mjs';

export const meta = { title: '90 approval countdown and timeout', setup: true, slow: true, needs: ['setup', 'designer: leave two cards alone for about 4 minutes'] };

export default async function (ctx) {
  const seen = { lefts: [] };
  const a = await ctx.makeVar('relai-smoke-90a');
  const b = await ctx.makeVar('relai-smoke-90b');
  await ctx.arm('Next: two variable deletes at once. Do NOT press anything on the cards. Watch: the seconds left, amber at 30, "×2" while the second waits. Go to send them.', async (host) => {
    // Watch the card without touching it until both have timed out
    const first = await waitForCard(host);
    seen.first = first;
    for (;;) {
      const c = await host.panel().do(() => (document.getElementById('approvalCard').classList.contains('show') ? { left: document.getElementById('approvalLeft').textContent, low: document.getElementById('approvalLeft').classList.contains('low'), n: document.getElementById('approvalN').textContent } : null));
      if (!c) break;
      seen.lefts.push(c);
      await ctx.sleep(2000);
    }
  });
  const ra = ctx.call('manage_variables', { action: 'delete', variableId: a }, { note: 'first card' });
  const rb = ctx.call('manage_variables', { action: 'delete', variableId: b }, { note: 'second card (queued)' });
  const [x, y] = await Promise.all([ra, rb]);
  ctx.check('both end in approval_timeout', x.code === 'approval_timeout' && y.code === 'approval_timeout', { a: [x.code, x.ms], b: [y.code, y.ms] });
  ctx.check('the first timed out after about 120 s', x.ms > 110000 && x.ms < 135000, x.ms);
  ctx.check('both variables are still there', (await ctx.varExists(a)) && (await ctx.varExists(b)));
  await ctx.look('The card showed seconds left, turned amber at 30, showed ×2 while queued, and each row then read that it timed out.', async (host) => {
    const secs = seen.lefts.map((l) => Number((l.left.match(/\d+/) || [])[0]));
    const amberOk = seen.lefts.every((l, i) => l.low === secs[i] <= 30);
    const sawAmber = seen.lefts.some((l) => l.low);
    const sawTwo = seen.lefts.some((l) => l.n === '×2');
    const counts = secs.length > 2 && secs[0] > secs[1];
    const timedOut = await say(host, 'approval_timed_out');
    const rows = (await feed(host)).filter((r) => r.errors.includes(timedOut));
    return { ok: counts && amberOk && sawAmber && sawTwo && rows.length === 2, detail: { counts, amberOk, sawAmber, sawTwo, rows: rows.length, first: seen.lefts[0], last: seen.lefts.at(-1) } };
  });
  await ctx.script(`for (const id of ${JSON.stringify([a, b])}) (await figma.variables.getVariableByIdAsync(id))?.remove(); return true;`, { note: 'cleanup variables' });
}
