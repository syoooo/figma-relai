// 44. Push carries a lease: two files linked to one kit; A pushes; B, which has not synced
// since, is refused, naming the kit's size, its date and the file that last wrote it;
// force:true overrides.
export const meta = { title: '44 push with a lease', files: ['a', 'b'], needs: ['two files open with the plugin'] };

const KIT = 'relai-smoke-44';

export default async function (ctx) {
  const priorA = (await ctx.call('manage_conventions', { action: 'get' }, { note: 'A conventions before' })).json?.content ?? null;
  const priorB = (await ctx.call('manage_conventions', { action: 'get' }, { target: 'b', note: 'B conventions before' })).json?.content ?? null;
  await ctx.call('manage_rulesets', { action: 'save', name: KIT, conventions: '# relai-smoke 44 kit\n\n- Shared rule.\n' }, { note: 'save the kit' });
  await ctx.call('manage_rulesets', { action: 'link', name: KIT, restore: true }, { note: 'link A' });
  await ctx.call('manage_rulesets', { action: 'link', name: KIT, restore: true }, { target: 'b', note: 'link B' });
  const A = '# relai-smoke 44 kit\n\n- Shared rule.\n- Added in file A.\n';
  await ctx.call('manage_conventions', { action: 'set', content: A }, { note: 'A writes a rule' });
  const pa = await ctx.call('manage_rulesets', { action: 'push' }, { note: 'A pushes' });
  ctx.check('A’s push goes through', !pa.isError, pa.text.slice(0, 300));
  await ctx.call('manage_conventions', { action: 'set', content: '# relai-smoke 44 kit\n\n- Shared rule.\n- Added in file B.\n' }, { target: 'b', note: 'B writes a rule' });
  const pb = await ctx.call('manage_rulesets', { action: 'push' }, { target: 'b', note: 'B pushes without syncing' });
  ctx.check('B’s push is refused (kit_lease), nothing applied', pb.isError && pb.outcome === 'not_applied' && /has changed since this file last synced it/.test(pb.text), { code: pb.code, outcome: pb.outcome, text: pb.text.slice(0, 300) });
  ctx.check('it names the kit’s size, its date and the file that last wrote it', pb.text.includes(`kit ${A.length} chars, updated `) && /updated \d{4}-\d{2}-\d{2}T/.test(pb.text) && pb.text.includes(`by "${ctx.target.file}"`), pb.text.slice(0, 400));
  const kitAfter = await ctx.call('manage_rulesets', { action: 'export', name: KIT }, { note: 'the kit after the refusal' });
  ctx.check('the kit still holds A’s law', kitAfter.text.includes('Added in file A.') && !kitAfter.text.includes('Added in file B.'), kitAfter.text.slice(0, 300));
  const pf = await ctx.call('manage_rulesets', { action: 'push', force: true }, { target: 'b', note: 'B pushes with force' });
  const kitForced = await ctx.call('manage_rulesets', { action: 'export', name: KIT }, { note: 'the kit after force' });
  ctx.check('force:true overrides', !pf.isError && kitForced.text.includes('Added in file B.'), { push: pf.text.slice(0, 200), kit: kitForced.text.slice(0, 200) });
  await ctx.call('manage_rulesets', { action: 'unlink' }, { note: 'cleanup unlink A' });
  await ctx.call('manage_rulesets', { action: 'unlink' }, { target: 'b', note: 'cleanup unlink B' });
  await ctx.call('manage_rulesets', { action: 'delete', name: KIT }, { note: 'cleanup kit' });
  await ctx.call('manage_conventions', { action: 'set', content: priorA ?? '' }, { note: 'restore A conventions' });
  await ctx.call('manage_conventions', { action: 'set', content: priorB ?? '' }, { target: 'b', note: 'restore B conventions' });
}
