// 93. A refused panel action is undone: flipping the code toggle during a script flips back.
import { feed, panelSettings, say, setCodeExec } from '../lib/designer.mjs';

export const meta = { title: '93 code toggle during a script', needs: ['designer: flip the code toggle while a script runs'] };

export default async function (ctx) {
  await ctx.arm('Next: a 20-second script. While it runs, flip コード実行を許可 in the panel. Go to start it.', async (host) => {
    await host.panel().waitFor(() => scriptHold.running, { label: 'a script running' });
    await ctx.sleep(2000);
    await setCodeExec(host, false, 'a', { now: true });
  });
  const run = ctx.script('for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 1000)); return "done";', { note: '20 s script', timeoutMs: 60000 });
  await ctx.pause('Go after you flipped it (the script keeps running).', () => ctx.settle());
  const r = await run;
  ctx.check('the script ran to the end', r.outcome === 'applied', { outcome: r.outcome, code: r.code });
  const x = await ctx.script('return "code still on";', { note: 'code execution still on?' });
  ctx.check('code execution is still on afterwards', x.outcome === 'applied', { code: x.code });
  await ctx.look('The toggle flipped back by itself and the feed said the action was not applied.', async (host) => {
    const line = (await say(host, 'refused_running')).replace('{what}', await say(host, 'msg_save_settings'));
    const s = await panelSettings(host);
    const rows = await feed(host);
    return { ok: s.allowExec === true && rows.some((x) => x.errors.includes(line)), detail: { s, line } };
  });
}
