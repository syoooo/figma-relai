// 98. The write log says why: denied, timeout and stopped.
import { answerCard, say, stop, waitForCard } from '../lib/designer.mjs';

export const meta = { title: '98 write log reasons', slow: true, needs: ['designer: Deny one card, leave one 120 s, Stop one'] };

export default async function (ctx) {
  const v = await ctx.makeVar('relai-smoke-98');
  const del = (note) => ctx.call('manage_variables', { action: 'delete', variableId: v }, { note });
  await ctx.arm('Next card: press Deny (拒否). Go to send it.', (host) => answerCard(host, false));
  const a = await del('deny');
  await ctx.arm('Next card: leave it alone for 120 s. Go to send it.', () => {});
  const b = await del('timeout');
  await ctx.arm('Next card: press Stop in the panel while the card shows. Go to send it.', async (host) => {
    await waitForCard(host);
    await stop(host);
  });
  const c = await del('stop');
  ctx.check('codes: denied_by_designer, approval_timeout, cancelled', a.code === 'denied_by_designer' && b.code === 'approval_timeout' && c.code === 'cancelled', [a.code, b.code, c.code]);
  const ev = await ctx.call('get_events', { scope: 'agent' }, { target: false, note: 'agent log' });
  const t = ev.text;
  ctx.check('get_events agent lists the three', /denied_by_designer/.test(t) && /approval_timeout/.test(t) && /cancelled/.test(t), t.slice(-800));
  const log = await ctx.batch([{ command: 'list_write_log', params: { limit: 20 } }], { note: 'plugin write log' });
  ctx.check('the plugin write log says denied, timeout and stopped', /"denied"/.test(log.text) && /"timeout"/.test(log.text) && /"stopped"/.test(log.text), log.text.slice(0, 800));
  await ctx.look('HISTORY in the panel shows the three with their reasons.', async (host) => {
    const p = host.panel();
    await p.do(() => {
      openHistModal();
      return true;
    });
    const words = [await say(host, 'why_denied'), await say(host, 'why_timeout'), await say(host, 'why_stopped')];
    const text = await p.waitFor((w) => {
      const s = document.getElementById('histList').textContent;
      return w.every((x) => s.includes(x)) ? s : null;
    }, { timeout: 5000, label: 'history with the three reasons' }, words).catch(() => null);
    return { ok: !!text, detail: { words, text: text ?? (await p.text('#histList')) } };
  });
  await ctx.script(`(await figma.variables.getVariableByIdAsync(${JSON.stringify(v)}))?.remove(); return true;`, { note: 'cleanup variable' });
}
