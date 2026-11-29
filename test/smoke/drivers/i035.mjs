// 35. A page guarded from the NO-GO window refuses writes to its nodes, naming the page;
// unguarding from the panel restores them. manage_pages unguard on it is refused as
// designer-only and points to the panel; a zone the agent added itself in this plugin
// session can be lifted by the agent; guard without pageId is refused.
import { setGuard } from '../lib/designer.mjs';

export const meta = { title: '35 no-go page and who may lift it', setup: true, needs: ['setup', 'designer: unguard the page from the panel, then guard it again'] };

export default async function (ctx) {
  const fx = ctx.need('fencedPageId', 'fencedTextId');
  const w = await ctx.call('set_properties', { nodeIds: [fx.fencedTextId], properties: { opacity: 0.5 } }, { note: 'write on the guarded page' });
  ctx.check('the write is refused, naming the page', w.code === 'guard_blocked' && w.outcome === 'not_applied' && w.text.includes('relai-smoke-fenced'), { code: w.code, text: w.text.slice(0, 300) });
  const u = await ctx.call('manage_pages', { action: 'unguard', pageId: fx.fencedPageId }, { note: 'agent unguards the designer’s page' });
  ctx.check('unguard is refused as designer-only and points to the panel', u.code === 'designer_only' && /Designer-only/.test(u.text) && /panel/i.test(u.text), { code: u.code, text: u.text.slice(0, 300) });
  ctx.check('the page is still guarded', ctx.guarded(await ctx.guards(), fx.fencedPageId));
  const np = await ctx.call('manage_pages', { action: 'guard' }, { note: 'guard without pageId' });
  ctx.check('guard without pageId is refused', np.isError && /pageId/.test(np.text), np.text.slice(0, 300));

  const mk = await ctx.call('manage_pages', { action: 'create', name: 'relai-smoke-35-agent' }, { note: 'a page for the agent' });
  const agentPage = mk.json?.id ?? mk.json?.data?.id ?? JSON.stringify(mk.json ?? {}).match(/"id":\s*"([^"]+)"/)?.[1];
  const g = await ctx.call('manage_pages', { action: 'guard', pageId: agentPage }, { note: 'agent guards its own page' });
  ctx.check('the agent can add a zone', !g.isError && ctx.guarded(await ctx.guards(), agentPage), g.text.slice(0, 300));
  const ul = await ctx.call('manage_pages', { action: 'unguard', pageId: agentPage }, { note: 'agent lifts its own zone' });
  ctx.check('and lift its own zone in the same plugin session', !ul.isError && !ctx.guarded(await ctx.guards(), agentPage), ul.text.slice(0, 300));

  await ctx.pause('In the panel’s NO-GO window, turn the page "relai-smoke-fenced" off. Then go.', (host) => setGuard(host, 'relai-smoke-fenced', false));
  const w2 = await ctx.call('set_properties', { nodeIds: [fx.fencedTextId], properties: { opacity: 0.5 } }, { note: 'write after the panel unguard' });
  ctx.check('after the panel unguard the write goes through', !w2.isError && w2.outcome === 'applied', { code: w2.code, text: w2.text.slice(0, 200) });
  await ctx.call('set_properties', { nodeIds: [fx.fencedTextId], properties: { opacity: 1 } }, { note: 'put the opacity back' });
  await ctx.pause('Turn the page "relai-smoke-fenced" back on in the NO-GO window. Then go.', (host) => setGuard(host, 'relai-smoke-fenced', true));
  ctx.check('the page is guarded again', ctx.guarded(await ctx.guards(), fx.fencedPageId));
  await ctx.call('manage_pages', { action: 'delete', pageId: agentPage }, { note: 'cleanup page' });
}
