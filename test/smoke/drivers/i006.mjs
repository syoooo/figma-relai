// 6. Stop during a large bulk set_text: the items already written are applied, the rest are
// skipped as cancelled, and the result is partial.
import { stop } from '../lib/designer.mjs';

export const meta = { title: '6 Stop during a bulk set_text', needs: ['designer: press Stop while the bulk edit runs'] };

const N = 80;

export default async function (ctx) {
  const mk = await ctx.script(
    `await figma.loadFontAsync({ family: "Inter", style: "Regular" });
     const f = figma.createFrame(); f.name = "relai-smoke-6"; f.x = 44300; f.resize(200, 200);
     const ids = [];
     for (let i = 0; i < ${N}; i++) { const t = figma.createText(); t.characters = "before " + i; f.appendChild(t); ids.push(t.id); }
     return { frame: f.id, ids };`,
    { note: `${N} text nodes` }
  );
  const { frame, ids = [] } = mk.json?.result ?? {};
  ctx.check(`${N} text nodes made`, ids.length === N, mk.text.slice(0, 200));
  await ctx.arm('Next: a bulk set_text over 80 texts (about 4 s). Press STOP in the activity header while it runs. Go to send it.', async (host) => {
    const p = host.panel();
    await p.waitFor(() => document.getElementById('haltSlot').classList.contains('armed'), { timeout: 15000, label: 'Stop armed' });
    await stop(host);
  });
  const r = await ctx.call('set_text', { items: ids.map((id) => ({ nodeId: id, text: 'after' })) }, { note: 'bulk set_text, Stop midway' });
  await ctx.settle();
  const items = Array.isArray(r.json) ? r.json : r.json?.results ?? [];
  const applied = items.filter((x) => x.outcome === 'applied').length;
  const cancelled = items.filter((x) => /Cancelled by designer/.test(x.error ?? '')).length;
  ctx.note('counts', { applied, cancelled, items: items.length });
  ctx.check('some items were written and the rest skipped as cancelled', applied > 0 && cancelled > 0 && applied + cancelled === N, { applied, cancelled, text: r.text.slice(0, 300) });
  ctx.check('the call is partial', r.meta?.partial === true || r.outcome === 'partial' || /partial/.test(r.receipts.join(' ')), { outcome: r.outcome, partial: r.meta?.partial, receipts: r.receipts });
  const after = await ctx.script(`return await Promise.all(${JSON.stringify(ids)}.map(async (id) => (await figma.getNodeByIdAsync(id)).characters));`, { note: 'texts after' });
  const written = (after.json?.result ?? []).filter((t) => t === 'after').length;
  ctx.check('the canvas matches: exactly the applied items changed', written === applied, { written, applied });
  await ctx.script(`(await figma.getNodeByIdAsync(${JSON.stringify(frame ?? '')}))?.remove(); return true;`, { note: 'cleanup' });
}
