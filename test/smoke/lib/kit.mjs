// The two-file kit setup items 91 and 107 share in the fake host: one kit, both files
// linked to it with rules of their own, A sends first and B's send is refused.
import { pressMoment, say, waitForMoment } from './designer.mjs';

export const KIT = 'relai-smoke-kit';

/** Save the kit and link both files to it without restoring (agent side; both modes). */
export async function linkBoth(ctx) {
  const s = await ctx.call('manage_rulesets', { action: 'save', name: KIT, conventions: '# relai-smoke kit\n\n- One rule for the smoke check.\n' }, { note: 'save the kit' });
  const la = await ctx.call('manage_rulesets', { action: 'link', name: KIT }, { note: 'link A (no restore)' });
  const lb = await ctx.call('manage_rulesets', { action: 'link', name: KIT }, { target: 'b', note: 'link B (no restore)' });
  return { s, la, lb };
}

/**
 * Fake host only: give each file rules of its own (so each differs from the kit), send
 * A's from A's file card, then send B's from B's card, which the kit refuses. Returns
 * what the cards showed on the way.
 */
export async function pushBoth(ctx, host) {
  const seen = {};
  await ctx.call('manage_conventions', { action: 'set', content: '# File A\n\n- Rule from file A.\n' }, { note: 'A has rules of its own' });
  await ctx.call('manage_conventions', { action: 'set', content: '# File B\n\n- Rule from file B, a little longer.\n' }, { target: 'b', note: 'B has rules of its own' });
  const push = (await say(host, 'moment_drift_push')).replace(/\{kit\}/g, KIT);
  seen.driftA = await waitForMoment(host, 'a', { has: push });
  await pressMoment(host, push, 'a');
  seen.doneA = await waitForMoment(host, 'a', { has: (await say(host, 'kit_done_push')).replace(/\{kit\}/g, KIT) });
  await pressMoment(host, await say(host, 'moment_ok'), 'a');
  await pressMoment(host, push, 'b');
  seen.refusedB = await waitForMoment(host, 'b', { has: await say(host, 'kit_export_compare', 'b') });
  return seen;
}
