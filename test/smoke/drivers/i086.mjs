// 86. The designer is never overwritten: a panel change during a script, or within 3 s after it, is not applied.
import { feed, panelSettings, say, setCodeExec, setGuard } from '../lib/designer.mjs';

export const meta = { title: '86 panel change during and right after a script', setup: true, needs: ['setup', 'designer: lift the guard during a script, flip a setting right after one'] };

const wait = (s) => `for (let i = 0; i < ${s}; i++) await new Promise((r) => setTimeout(r, 1000)); return "done";`;
const scriptRuns = (host) => host.panel().waitFor(() => scriptHold.running, { label: 'a script running' });
const scriptEnded = (host) => host.panel().waitFor(() => !scriptHold.running && scriptHold.approveAt > Date.now(), { timeout: 60000, label: 'a script just ended' });

export default async function (ctx) {
  const fx = ctx.need('fencedPageId');
  await ctx.arm('Next: a 20-second script. While it runs (within ~15 s of go), uncheck the no-go on "relai-smoke-fenced" in the panel. Go to start it.', async (host) => {
    await scriptRuns(host);
    await ctx.sleep(2000);
    await setGuard(host, 'relai-smoke-fenced', false, 'a', { now: true });
  });
  const run = ctx.script(wait(20), { note: '20 s script', timeoutMs: 60000 });
  await ctx.pause('Did you uncheck it while the script ran? Go when done (the script keeps running).', () => ctx.settle());
  const r = await run;
  ctx.check('the script finished', r.outcome === 'applied', { outcome: r.outcome, code: r.code });
  const g = await ctx.guards();
  ctx.check('the guard is still on after the script', ctx.guarded(g, fx.fencedPageId), g.text.slice(0, 200));
  await ctx.look('The checkbox went back, and the feed said "The no-go change was not applied because a script was running. Please do it again." (in the panel language).', async (host) => {
    const line = (await say(host, 'refused_running')).replace('{what}', await say(host, 'msg_guards_set'));
    const box = await host.panel().do(() => guardPages.find((p) => p.name === 'relai-smoke-fenced')?.guarded);
    const rows = await feed(host);
    return { ok: box === true && rows.some((x) => x.errors.includes(line)), detail: { box, line, rows: rows.slice(0, 4) } };
  });

  await ctx.arm('Next: a 6-second script. As soon as its feed row settles, flip コード実行を許可 (within 3 s). Go to start it.', async (host) => {
    await scriptRuns(host);
    await scriptEnded(host);
    await setCodeExec(host, false, 'a', { now: true });
  });
  await ctx.script(wait(6), { note: '6 s script', timeoutMs: 30000 });
  await ctx.pause('Go once you flipped the switch.', () => ctx.settle());
  await ctx.look('The switch went back by itself and the feed said to try again; コード実行を許可 is still ON.', async (host) => {
    const line = (await say(host, 'refused_cooldown')).replace('{what}', await say(host, 'msg_save_settings'));
    const s = await panelSettings(host);
    const rows = await feed(host);
    return { ok: s.allowExec === true && rows.some((x) => x.errors.includes(line)), detail: { s, line, rows: rows.slice(0, 4) } };
  });
}
