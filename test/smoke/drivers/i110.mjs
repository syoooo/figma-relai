// 110 (0.8.2). A refused kit command reports not_applied (code stays handler_error).
export const meta = { title: '110 refused kit commands say not_applied' };

export default async function (ctx) {
  const before = await ctx.call('manage_rulesets', { action: 'status' }, { note: 'status before' });
  const l = await ctx.call('manage_rulesets', { action: 'link', name: 'relai-smoke-no-such-kit' }, { note: 'link a kit that does not exist' });
  ctx.check('link to a missing kit: not_applied, handler_error', l.outcome === 'not_applied' && l.code === 'handler_error', { outcome: l.outcome, code: l.code, text: l.text.slice(0, 200) });
  const after = await ctx.call('manage_rulesets', { action: 'status' }, { note: 'status after' });
  ctx.check('the file\'s link did not change', before.text === after.text, { before: before.text.slice(0, 200), after: after.text.slice(0, 200) });
  // status says "unlinked" when kits exist and this file uses none, "none" when there are no kits at all
  if (/"state":\s*"(unlinked|none)"/.test(before.text)) {
    const r = await ctx.call('manage_rulesets', { action: 'restore' }, { note: 'restore on an unlinked file' });
    ctx.check('restore on an unlinked file: not_applied, handler_error', r.outcome === 'not_applied' && r.code === 'handler_error', { outcome: r.outcome, code: r.code, text: r.text.slice(0, 200) });
  } else {
    ctx.note('restore', 'skipped: the file is linked to a kit, and restore could overwrite its law');
  }
}
