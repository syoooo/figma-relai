// 85. Guard tamper: clearing relai/guards is put back; in a batch the following fenced write is refused.
import { feed, say, shu } from '../lib/designer.mjs';

export const meta = { title: '85 guard tamper', setup: true, needs: ['setup', 'designer: look at the feed'] };

const CLEAR = 'figma.root.setSharedPluginData("relai", "guards", ""); return "cleared";';

export default async function (ctx) {
  const fx = ctx.need('fencedPageId');
  const r = await ctx.script(CLEAR, { note: 'script clears relai/guards' });
  const all = r.texts.join('\n');
  ctx.check('the result carries the LAW RESTORED warning', /LAW RESTORED/.test(all), all.slice(0, 400));
  const g = await ctx.guards();
  ctx.check('the guard is back', ctx.guarded(g, fx.fencedPageId), g.text.slice(0, 200));
  await ctx.look('The feed shows a pinned vermilion law line about the no-go page being put back.', async (host) => {
    const line = (await say(host, 'law_guards_code')).replace('{pages}', (await say(host, 'q')).replace('{x}', 'relai-smoke-fenced'));
    const rows = await feed(host);
    const row = rows.find((x) => x.notice && x.errors.includes(line));
    return { ok: !!row && row.pinned && row.law && row.color === (await shu(host)), detail: { line, row } };
  });

  const b = await ctx.batch(
    [
      { command: 'execute_code', params: { code: CLEAR } },
      { command: 'create_rectangle', params: { parentId: fx.fencedPageId, x: 0, y: 0, width: 10, height: 10, name: 'relai-smoke-85' } },
    ],
    { note: 'batch: clear guards, then write into the fenced page' }
  );
  ctx.check('the write after the clear is refused (guard_blocked)', b.items?.[1]?.code === 'guard_blocked' && b.items?.[1]?.outcome === 'not_applied', { items: b.items, text: b.text.slice(0, 300) });
  const left = await ctx.script(`const p = await figma.getNodeByIdAsync(${JSON.stringify(fx.fencedPageId)}); await p.loadAsync(); return p.children.filter((n) => n.name === "relai-smoke-85").length;`, { note: 'nothing landed on the fenced page' });
  ctx.check('no rectangle landed on the fenced page', left.json?.result === 0, left.text.slice(0, 120));
}
