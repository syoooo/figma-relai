// 67 (0.8.0). Stop does not lie: Stop on a write script that awaits in its loop shows
// "Stop requested" until the command really ends, then the row settles on the real
// result, and the agent's [relai] line says the designer pressed Stop (or, with no
// result, cancel_unconfirmed / unknown). The checklist's 2–3 minutes are 12 s here:
// what matters is that the script is still running when Stop comes.
import { feed, say, stop } from '../lib/designer.mjs';

export const meta = { title: '67 Stop no longer lies' };

export default async function (ctx) {
  const seen = {};
  await ctx.arm('Next: a 12-second write script. About 4 s in, press Stop. Go to start it.', async (host) => {
    await ctx.sleep(4000);
    await stop(host);
    await ctx.sleep(300);
    // The script's row, not the newest one: a check the server sends meanwhile lands on top
    seen.during = (await feed(host)).find((x) => /execute/i.test(x.cmd));
    seen.requested = await say(host, 'cancel_requested');
  });
  const r = await ctx.script(
    'const ids = []; for (let i = 0; i < 12; i++) { const n = figma.createRectangle(); n.name = "relai-smoke-67"; n.x = 45900 + i * 12; ids.push(n.id); await new Promise((r) => setTimeout(r, 1000)); } return ids;',
    { note: '12 s write script, Stop at 4 s', timeoutMs: 60000 }
  );
  await ctx.settle();
  ctx.check('while it ran on, the row read "Stop requested"', seen.during?.text.includes(seen.requested) && seen.during?.st === 'cancelling', seen.during);
  const real = r.outcome === 'applied' && /designer pressed Stop/.test(r.receipts.join(' '));
  const silent = r.code === 'cancel_unconfirmed' && r.outcome === 'unknown';
  ctx.check('the agent gets the real result saying the designer pressed Stop, or cancel_unconfirmed', real || silent, { code: r.code, outcome: r.outcome, receipts: r.receipts, ms: r.ms });
  ctx.check('never "Cancelled by designer" for a command that went on to finish', !(real && /Cancelled by designer/.test(r.text)), r.text.slice(0, 200));
  await ctx.look('The row settled on the real result (no "Stop requested" left, "Stop came too late" when it succeeded).', async (host) => {
    const row = (await feed(host)).find((x) => /execute/i.test(x.cmd)) ?? (await feed(host))[0];
    const late = await say(host, 'cancel_too_late');
    const requested = await say(host, 'cancel_requested');
    const ok = row && row.st !== 'running' && row.st !== 'cancelling' && !row.text.includes(requested) && (!real || row.text.includes(late));
    return { ok, detail: row };
  });
  const ids = r.json?.result;
  await ctx.script('for (const n of figma.currentPage.findAll((n) => n.name === "relai-smoke-67")) n.remove(); return true;', { note: 'cleanup' });
  ctx.note('made before the end', Array.isArray(ids) ? ids.length : null);
}
