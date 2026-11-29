// 101 (0.8.2). Deny right after a script counts the first time; Approve waits out the script + 3 s.
import { feed, say, waitForCard } from '../lib/designer.mjs';

export const meta = { title: '101 Deny counts at once, Approve waits', setup: true, needs: ['setup', 'designer: Deny once, Approve once, narrow panel'] };

const SCRIPT = 'for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 1000)); return "done";';

export default async function (ctx) {
  const seen = {};
  const v = await ctx.makeVar('relai-smoke-101');
  await ctx.arm("Next: a 12-second script, and 3 s in a variable delete whose card appears while the script runs. Press Deny (拒否) once, right after the script's row settles. Go to start.", async (host) => {
    await waitForCard(host);
    const p = host.panel();
    await p.waitFor(() => !scriptHold.running && scriptHold.approveAt > Date.now(), { timeout: 30000, label: 'the script just ended' });
    await p.click('#approvalCard .approval-actions .deny');
    await ctx.sleep(1500);
    seen.afterDeny = await p.do(() => document.getElementById('approvalCard').classList.contains('show'));
  });
  const s1 = ctx.script(SCRIPT, { note: '12 s script', timeoutMs: 60000 });
  await ctx.sleep(3000);
  const d = await ctx.call('manage_variables', { action: 'delete', variableId: v }, { note: 'delete during the script, Deny' });
  await s1;
  ctx.check('one Deny gives denied_by_designer', d.code === 'denied_by_designer', { code: d.code, ms: d.ms });
  ctx.check('the variable is still there', await ctx.varExists(v));
  await ctx.look('The card closed on the first Deny and did not come back; the feed has no "not applied" line for it.', async (host) => {
    const line = (await say(host, 'refused_running')).replace('{what}', await say(host, 'msg_approval_response'));
    const line2 = (await say(host, 'refused_cooldown')).replace('{what}', await say(host, 'msg_approval_response'));
    const rows = await feed(host);
    const showing = await host.panel().do(() => document.getElementById('approvalCard').classList.contains('show'));
    return { ok: seen.afterDeny === false && !showing && !rows.some((x) => x.errors.includes(line) || x.errors.includes(line2)), detail: { afterDeny: seen.afterDeny, showing } };
  });

  await ctx.pause(
    'Make the panel narrow (drag the grip to about 320 px wide). Next: the same, but press Approve (承認) — it should be held while the script runs and for 3 s after, with a line under the buttons saying how long. Go to start.',
    (host) => host.panel().resize(320, 850),
    async (host) => {
      const p = host.panel();
      seen.running = await waitForCard(host);
      seen.layout = await p.do(() => {
        const a = document.getElementById('approvalApprove').getBoundingClientRect();
        const d = document.querySelector('#approvalCard .approval-actions .deny').getBoundingClientRect();
        const h = document.getElementById('approvalHold').getBoundingClientRect();
        return { width: window.innerWidth, sameLine: Math.abs(a.top - d.top) < 2, holdBelow: h.top >= Math.max(a.bottom, d.bottom) - 1 };
      });
      await p.waitFor(() => !scriptHold.running && scriptHold.approveAt > Date.now(), { timeout: 30000, label: 'the script just ended' });
      seen.cooling = await waitForCard(host);
      await p.click('#approvalApprove', { timeout: 10000 });
      seen.approvedAt = Date.now();
    }
  );
  const s2 = ctx.script(SCRIPT, { note: '12 s script', timeoutMs: 60000 });
  await ctx.sleep(3000);
  const a = await ctx.call('manage_variables', { action: 'delete', variableId: v }, { note: 'delete during the script, Approve' });
  await s2;
  ctx.check('Approve applied the delete', a.outcome === 'applied', { code: a.code, outcome: a.outcome, ms: a.ms });
  ctx.check('the variable is gone', !(await ctx.varExists(v)));
  await ctx.look('Approve was held with the wait on its own line under the buttons, Approve and Deny stayed on one line in the narrow panel, and it opened by itself.', async (host) => {
    const running = await say(host, 'approval_hold_running');
    const r = seen.running;
    const c = seen.cooling;
    const ok = r?.approveDisabled && r.hold === running && c?.approveDisabled && /\d/.test(c.hold) && seen.layout?.sameLine && seen.layout?.holdBelow && seen.layout?.width === 320 && !!seen.approvedAt;
    return { ok, detail: seen };
  });
}
