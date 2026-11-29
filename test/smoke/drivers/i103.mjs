// 103 (0.8.2). An idle plugin stays connected: no relay drop for 5 minutes of silence,
// then 5 more with the Figma window hidden. What it checks is Figma's own throttling of
// a hidden window, so it runs in Figma only. The driver sees for itself when the window
// is hidden (Figma has no on-screen window left).
import { figmaWindowsOnScreen, promptUntil } from '../lib/figma.mjs';

export const meta = { title: '103 idle plugin stays connected (about 11 min)', fake: false,
  needs: ['person: leave Figma alone; second half with the Figma window hidden'] };

async function idle(ctx, label, minutes, watch) {
  const t0 = Date.now();
  const seen = [];
  while (Date.now() - t0 < minutes * 60000) {
    await ctx.sleep(Math.min(30000, minutes * 60000));
    const r = await ctx.rooms();
    seen.push({ s: Math.round((Date.now() - t0) / 1000), present: r.text.includes(ctx.target.file), ...(watch ? { hidden: watch() } : {}) });
  }
  const log = ctx.serverLog(t0);
  ctx.note(`${label}: presence every 30 s`, seen);
  ctx.check(`${label}: listed in every check`, seen.every((x) => x.present), seen);
  // "Closing stale connection" is the sweep 0.8.2 fixed (an answered ping did not count as activity)
  ctx.check(`${label}: the relay closed no connection as stale or for a missed ping`, !/Closing stale connection|terminating unresponsive socket/.test(log), log.split('\n').filter((l) => /stale|terminating|socket closed/.test(l)).slice(0, 10));
  ctx.note(`${label}: socket closes logged`, (log.match(/socket closed code=\d+/g) ?? []).length);
  return seen;
}

export default async function (ctx) {
  const minutes = ctx.opts.idleMinutes ?? 5;
  const hidden = () => figmaWindowsOnScreen(ctx).length === 0;
  await promptUntil(ctx, { act: 'leave', message: `Leave Figma alone for about ${minutes} minutes (do not touch the panel).`, until: async () => true });
  await idle(ctx, 'idle, window visible', minutes);
  const ok = await promptUntil(ctx, {
    act: 'hide-window',
    message: `Now hide (⌘H) or minimize the Figma window and leave it so for ${minutes} minutes. The run goes on by itself once it is hidden.`,
    until: async () => hidden(),
    timeoutMs: 60 * 60000,
  });
  ctx.check('the Figma window was hidden', ok);
  if (!ok) return;
  const seen = await idle(ctx, 'idle, window hidden', minutes, hidden);
  ctx.check('the window stayed hidden the whole time', seen.every((x) => x.hidden), seen);
  const r = await ctx.call('get_document_overview', {}, { note: 'answers after the idle time' });
  ctx.check('a call after the idle time answers at once', !r.isError && r.ms < 5000, { ms: r.ms, code: r.code });
}
