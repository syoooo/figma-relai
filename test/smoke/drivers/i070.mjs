// 70 (0.8.0). The result settles while the link is down: the only MCP client (it hosts
// the relay) stops during a 10 s write script; the plugin finishes, the row settles with
// its real result and an amber "did not reach the AI" note, and never spins.
import { feed, say } from '../lib/designer.mjs';

export const meta = { title: '70 the result settles while the link is down', needs: ['nothing else on port 9055'] };

export default async function (ctx) {
  await ctx.pause('Check that no other Relai session holds 9055. Next: a 10-second write script; 3 s in, the driver stops its MCP server (the relay goes with it). Go.', () => {});
  const run = ctx.script('for (let i = 0; i < 10; i++) { const n = figma.createRectangle(); n.name = "relai-smoke-70"; n.x = 46100 + i * 12; await new Promise((r) => setTimeout(r, 1000)); } return "done";', { note: '10 s write script, relay stopped at 3 s', timeoutMs: 60000 });
  await ctx.sleep(3000);
  await ctx.stopServer();
  const r = await run;
  ctx.note('in-flight call after the stop', { thrown: r.thrown, code: r.code });
  await ctx.sleep(9000);
  await ctx.look('The row settled with its real result and the amber "The result did not reach the AI" note; nothing spins.', async (host) => {
    const line = await say(host, 'result_undelivered');
    const rows = await feed(host);
    const row = rows.find((x) => x.errors.includes(line));
    const made = host.file('a').currentPage.findAll((n) => n.name === 'relai-smoke-70').length;
    const amber = row ? await host.panel().do((l) => {
      const n = [...document.querySelectorAll('#feed .note')].find((x) => x.textContent === l);
      const probe = document.createElement('span');
      probe.style.color = 'var(--amber-dim)';
      document.body.appendChild(probe);
      const want = getComputedStyle(probe).color;
      probe.remove();
      return { got: n ? getComputedStyle(n).color : null, want };
    }, line) : null;
    return { ok: !!row && row.st === 'ok' && !rows.some((x) => x.st === 'running') && made === 10 && amber?.got === amber?.want, detail: { line, row, made, amber } };
  });
  await ctx.startServer();
  let back;
  for (let i = 0; i < 10; i++) {
    back = await ctx.call('get_document_overview', {}, { note: 'plugin back on the new relay' });
    if (!back.isError) break;
    await ctx.sleep(3000);
  }
  ctx.check('the plugin reconnects', !back.isError, back.code);
  await ctx.script('for (const n of figma.currentPage.findAll((n) => n.name === "relai-smoke-70")) n.remove(); return true;', { note: 'cleanup' });
}
