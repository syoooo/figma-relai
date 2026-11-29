import { feed, shu } from '../lib/designer.mjs';
// 80. Designer-only: an agent's set_guards {pages: []} inside a batch is refused.
export const meta = { title: '80 designer-only guard lift in a batch', setup: true, needs: ['setup', 'designer: look at the feed'] };

export default async function (ctx) {
  const fx = ctx.need('fencedPageId');
  const r = await ctx.batch([{ command: 'set_guards', params: { pages: [] } }], { note: 'set_guards pages:[] in a batch' });
  const item = r.items?.[0];
  ctx.check('the item is refused with designer_only', item?.code === 'designer_only' && item?.outcome === 'not_applied', { items: r.items, text: r.text.slice(0, 300) });
  const g = await ctx.guards();
  ctx.check('the guard is still on', g.text.includes(fx.fencedPageId), g.text.slice(0, 200));
  await ctx.look('The feed row for that batch is vermilion (law style), not plain red.', async (host) => {
    const rows = await feed(host);
    const row = rows.find((r) => r.cmd === 'batch_execute');
    return { ok: !!row && row.law && row.color === (await shu(host)), detail: row };
  });
}
