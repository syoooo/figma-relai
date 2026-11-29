// 99. The panel reports itself lost: the only MCP client stops while a script runs.
import { feed, say } from '../lib/designer.mjs';

export const meta = { title: '99 panel_lost when the relay goes', needs: ['nothing else on port 9055', 'designer: look at the feed'] };

export default async function (ctx) {
  await ctx.pause('Check that no other Relai session holds 9055 (this daemon must host the relay). Next: a 20-second script; 5 s in, the driver stops its MCP server (the relay goes with it) and starts a new one. Go.', () => {});
  const run = ctx.script('for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 1000)); return "done";', { note: '20 s script, relay stopped midway', timeoutMs: 60000 });
  await ctx.sleep(5000);
  await ctx.stopServer();
  const r = await run;
  ctx.note('in-flight call after the stop', { thrown: r.thrown, code: r.code });
  await ctx.sleep(20000);
  await ctx.startServer();
  await ctx.look('When the script ended, the feed showed a panel_lost notice saying the relay link dropped.', async (host) => {
    const line = await say(host, 'panel_lost');
    const rows = await feed(host);
    return { ok: rows.some((x) => x.notice && x.errors.includes(line)), detail: { line, rows: rows.slice(0, 3) } };
  });
  let back;
  for (let i = 0; i < 10; i++) {
    back = await ctx.call('get_document_overview', {}, { note: 'plugin back on the new relay' });
    if (!back.isError) break;
    await ctx.sleep(3000);
  }
  ctx.check('the plugin reconnects to the new relay', !back.isError, back.code);
}
