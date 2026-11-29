// 95. A closed plugin fails the call at once (link_dropped / unknown), not after its timeout.
export const meta = { title: '95 closing the plugin mid-call', needs: ['designer: close the plugin during a script, then reopen it'] };

export default async function (ctx) {
  await ctx.arm('Next: a 20-second script. About 5 s after go, close the plugin (the panel, not the file). Go to start it.', async (host) => {
    await ctx.sleep(5000);
    await host.closePlugin();
  });
  const t0 = Date.now();
  const r = await ctx.script('for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 1000)); return "done";', { note: '20 s script, plugin closed midway', timeoutMs: 60000 });
  const endedAt = t0 + r.ms;
  ctx.note('callMs', r.ms);
  ctx.check('link_dropped with outcome unknown', r.code === 'link_dropped' && r.outcome === 'unknown', { code: r.code, outcome: r.outcome, text: r.text.slice(0, 200) });
  // The relay this server hosts logs the plugin's socket closing; the call should fail within a second or two of it
  const closedAt = ctx.serverLogAt(t0, /\[relay\] socket closed/);
  ctx.check('it failed within 2.5 s of the plugin closing (relay log)', closedAt !== undefined && endedAt - closedAt < 2500, { closedAfterMs: closedAt === undefined ? 'no close logged: is this server hosting the relay?' : closedAt - t0, failedAfterMs: r.ms });
  await ctx.pause('Run the plugin again in the same file. Go after it shows connected.', (host) => host.openPlugin());
  const back = await ctx.call('get_document_overview', {}, { note: 'plugin back' });
  ctx.check('the plugin answers again', !back.isError, back.code);
}
