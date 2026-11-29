// 43. Restore does not walk backwards: with the file linked to a kit, newer conventions in
// the file make restore refuse, naming both sizes and both dates; the file card leads with
// "Send mine to the kit"; force:true goes through.
import { say, waitForMoment } from '../lib/designer.mjs';

export const meta = { title: '43 restore will not walk backwards', needs: ['designer: look at the file card'] };

const KIT = 'relai-smoke-43';
const OLD = '# relai-smoke 43 kit\n\n- The rule the kit holds.\n';
const NEW = '# relai-smoke 43 file\n\n- The rule the kit holds.\n- A newer rule written in the file.\n';

export default async function (ctx) {
  const prior = (await ctx.call('manage_conventions', { action: 'get' }, { note: 'conventions before' })).json?.content ?? null;
  const s = await ctx.call('manage_rulesets', { action: 'save', name: KIT, conventions: OLD }, { note: 'save the kit' });
  ctx.check('the kit is saved', !s.isError, s.text.slice(0, 200));
  const l = await ctx.call('manage_rulesets', { action: 'link', name: KIT, restore: true }, { note: 'link and restore once' });
  ctx.check('linked and restored', !l.isError && (await ctx.call('manage_conventions', { action: 'get' }, { note: 'conventions after the link' })).json?.content === OLD, l.text.slice(0, 200));
  await ctx.sleep(20);
  await ctx.call('manage_conventions', { action: 'set', content: NEW }, { note: 'newer law written in the file' });
  const r = await ctx.call('manage_rulesets', { action: 'restore' }, { note: 'restore' });
  ctx.check('restore is refused (kit_older), nothing applied', r.isError && r.outcome === 'not_applied' && /Restore would overwrite newer law/.test(r.text), { code: r.code, outcome: r.outcome, text: r.text.slice(0, 300) });
  ctx.check('it names both sizes', r.text.includes(`(${NEW.length} chars, written `) && r.text.includes(`(${OLD.length} chars, `), r.text.slice(0, 400));
  ctx.check('and both dates', (r.text.match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/g) ?? []).length >= 2, r.text.slice(0, 400));
  const still = await ctx.call('manage_conventions', { action: 'get' }, { note: 'conventions after the refusal' });
  ctx.check('the file keeps its newer law', still.json?.content === NEW);
  await ctx.look('The file card leads with “Send mine to the kit” (the file is the newer side).', async (host) => {
    const push = (await say(host, 'moment_drift_push')).replace(/\{kit\}/g, KIT);
    const card = await waitForMoment(host, 'a', { has: push }).catch((e) => ({ error: String(e) }));
    return { ok: card?.buttons?.[0]?.label === push, detail: card };
  });
  const f = await ctx.call('manage_rulesets', { action: 'restore', force: true }, { note: 'restore force:true' });
  const back = await ctx.call('manage_conventions', { action: 'get' }, { note: 'conventions after force' });
  ctx.check('force:true goes through', !f.isError && back.json?.content === OLD, { text: f.text.slice(0, 200), content: back.json?.content });
  await ctx.call('manage_rulesets', { action: 'unlink' }, { note: 'cleanup unlink' });
  await ctx.call('manage_rulesets', { action: 'delete', name: KIT }, { note: 'cleanup kit' });
  await ctx.call('manage_conventions', { action: 'set', content: prior ?? '' }, { note: 'restore conventions' });
}
