// 103 (0.8.2). An idle plugin stays connected: no relay drop for 5 minutes of silence.
export const meta = { title: '103 idle plugin stays connected (about 6 min)', fake: false, // what it checks is Figma's own throttling of a hidden window
  needs: ['designer: leave Figma alone; second half with the Figma window hidden'] };

async function idle(ctx, label, minutes) {
  const t0 = Date.now();
  const seen = [];
  while (Date.now() - t0 < minutes * 60000) {
    await ctx.sleep(30000);
    const r = await ctx.rooms();
    seen.push({ s: Math.round((Date.now() - t0) / 1000), present: r.text.includes(ctx.target.file) });
  }
  const log = ctx.serverLog(t0);
  ctx.note(`${label}: presence every 30 s`, seen);
  ctx.check(`${label}: listed in every check`, seen.every((x) => x.present), seen);
  // "Closing stale connection" is the sweep 0.8.2 fixed (an answered ping did not count as activity)
  ctx.check(`${label}: the relay closed no connection as stale or for a missed ping`, !/Closing stale connection|terminating unresponsive socket/.test(log), log.split('\n').filter((l) => /stale|terminating|socket closed/.test(l)).slice(0, 10));
  ctx.note(`${label}: socket closes logged`, (log.match(/socket closed code=\d+/g) ?? []).length);
}

export default async function (ctx) {
  await ctx.pause('Leave Figma alone for about 5 minutes (do not touch the panel). Go to start.');
  await idle(ctx, 'idle, window visible', 5);
  await ctx.pause('Now hide or minimize the Figma window (or let the display sleep) for 5 minutes. Go to start.');
  await idle(ctx, 'idle, window hidden', 5);
  const r = await ctx.call('get_document_overview', {}, { note: 'answers after the idle time' });
  ctx.check('a call after the idle time answers at once', !r.isError && r.ms < 5000, { ms: r.ms, code: r.code });
}
