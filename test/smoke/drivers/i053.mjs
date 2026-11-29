// 53. The relay reaps dead sockets and never a busy one: a 2-3 minute script that keeps the
// plugin's thread busy runs to its end with the plugin connected the whole time; then the
// plugin closes, presence flips within seconds and the close code is logged.
export const meta = { title: '53 a long busy script, then a close', slow: true, timeoutMs: 8 * 60000, needs: ['designer: close the plugin after the script'] };

export default async function (ctx) {
  const t0 = Date.now();
  const r = await ctx.script(
    `const end = Date.now() + 150000; let n = 0, laps = 0;
     while (Date.now() < end) {
       const lap = Date.now() + 2000;
       while (Date.now() < lap) { n = (n + 1) % 1000003; }
       laps++;
       await new Promise((r) => setTimeout(r, 20));
     }
     return { laps, nodes: figma.currentPage.findAll(() => true).length };`,
    { note: '150 s busy script', timeoutMs: 240000 }
  );
  ctx.check('the script runs to its end', !r.isError && r.outcome === 'applied' && (r.json?.result?.laps ?? 0) >= 60, { ms: Date.now() - t0, code: r.code, text: r.text.slice(0, 200) });
  ctx.check('it took the whole 2.5 minutes (it was not cut short)', Date.now() - t0 >= 149000, Date.now() - t0);
  const after = await ctx.call('get_document_overview', {}, { note: 'the plugin is still there' });
  ctx.check('the plugin stayed connected', !after.isError, { code: after.code });
  const since = Date.now();
  await ctx.pause('Close the plugin. Then go.', (host) => host.closePlugin());
  let gone = null;
  for (let i = 0; i < 20 && gone === null; i++) {
    const rooms = await ctx.rooms();
    if (!rooms.text.includes(ctx.target.room)) gone = Date.now() - since;
    else await ctx.sleep(500);
  }
  ctx.check('presence flips within seconds', gone !== null && gone < 10000, { gone });
  ctx.check('the close code is logged', ctx.mode === 'real' || /socket closed code=\d+/.test(ctx.serverLog(since)), ctx.mode === 'real' ? 'real mode: read the server log' : ctx.serverLog(since).slice(-400));
}
