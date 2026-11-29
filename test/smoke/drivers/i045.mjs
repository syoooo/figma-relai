// 45. A kit that won't hold a write says so: after a push, close and reopen the plugin →
// the kit still holds the new law. The kit lives in Figma's clientStorage, whose real
// read-back after a plugin restart is what this checks (a fake store cannot).
import { promptUntil, waitRoom } from '../lib/figma.mjs';

export const meta = { title: '45 a pushed kit survives a plugin restart', fake: false, needs: ['person: close and reopen the plugin'] };

const KIT = 'relai-smoke-045';

export default async function (ctx) {
  const room = ctx.target.room;
  if (!room) throw new Error('start with --room <room> for this item');
  const stamp = Date.now().toString(36);
  const conv0 = await ctx.call('manage_conventions', { action: 'get' }, { note: 'file law before' });
  const law0 = conv0.json?.content ?? '';
  const list0 = await ctx.call('manage_rulesets', { action: 'list' }, { note: 'kits before' });
  const linked0 = list0.json?.linked ?? null;
  ctx.check('no kit left over from an earlier run', !(list0.json?.rulesets ?? []).some((s) => s.name === KIT), list0.json?.rulesets?.map((s) => s.name));
  try {
    const sv = await ctx.call('manage_rulesets', { action: 'save', name: KIT, conventions: `relai-smoke 045 first ${stamp}` }, { note: 'save a kit' });
    ctx.check('kit saved', sv.outcome === 'applied', sv.text.slice(0, 200));
    const ln = await ctx.call('manage_rulesets', { action: 'link', name: KIT }, { note: 'link the file' });
    ctx.check('file linked', ln.outcome === 'applied', ln.text.slice(0, 200));
    const law = `relai-smoke 045 pushed ${stamp}`;
    const set = await ctx.call('manage_conventions', { action: 'set', content: law }, { note: 'new file law' });
    ctx.check('file law written', set.outcome === 'applied', set.text.slice(0, 200));
    const push = await ctx.call('manage_rulesets', { action: 'push' }, { note: 'push to the kit' });
    ctx.check('push applied', push.outcome === 'applied', push.text.slice(0, 300));
    const ex0 = await ctx.call('manage_rulesets', { action: 'export', name: KIT }, { note: 'export before the restart' });
    ctx.check('the kit holds the pushed law in this plugin run', ex0.text.includes(law), ex0.text.slice(0, 300));

    let gone = false;
    const back = await promptUntil(ctx, {
      act: 'reopen-plugin',
      message: `Close the Relai plugin in "${ctx.target.file}" and run it again. The run goes on by itself once it is back.`,
      until: async () => {
        if (!gone) gone = await waitRoom(ctx, room, false, 1);
        return gone && (await waitRoom(ctx, room, true, 1));
      },
    });
    ctx.check('the plugin closed and came back on the same room', back, { gone });
    if (!back) return;
    const ex1 = await ctx.call('manage_rulesets', { action: 'export', name: KIT }, { note: 'export after the restart' });
    ctx.check('after the restart the kit still holds the pushed law', ex1.text.includes(law), ex1.text.slice(0, 300));
    const st = await ctx.call('manage_rulesets', { action: 'status' }, { note: 'status after the restart' });
    ctx.note('status after the restart', st.json);
    ctx.check('and the file reads in sync with it', st.json?.state === 'in-sync', st.json?.state);
  } finally {
    await ctx.call('manage_rulesets', { action: 'unlink' }, { note: 'cleanup: unlink' });
    await ctx.call('manage_rulesets', { action: 'delete', name: KIT }, { note: 'cleanup: delete the kit' });
    await ctx.call('manage_conventions', { action: 'set', content: law0 }, { note: 'cleanup: file law back' });
    if (linked0) await ctx.call('manage_rulesets', { action: 'link', name: linked0 }, { note: 'cleanup: link the kit it had' });
    const after = await ctx.call('manage_conventions', { action: 'get' }, { note: 'file law after' });
    ctx.check('the file law is back to what it was', (after.json?.content ?? '') === law0, { before: law0.slice(0, 120), after: String(after.json?.content).slice(0, 120) });
  }
}
