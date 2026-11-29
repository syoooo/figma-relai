// 89. Precedents before the write: on the approval card, first in a plain write's result, on the batch item.
import { answerCard } from '../lib/designer.mjs';

export const meta = { title: '89 precedents before the write', setup: true, needs: ['setup', 'designer: Deny one card'] };

export default async function (ctx) {
  const seen = {};
  const mk = await ctx.script(
    `const ids = []; for (let i = 0; i < 10; i++) { const r = figma.createRectangle(); r.name = "relai-smoke-89-" + i; r.x = 43000 + i * 20; r.resize(10, 10); ids.push(r.id); } return ids;`,
    { note: 'ten rectangles' }
  );
  const ids = mk.json?.result;
  if (!ctx.check('made ten rectangles', Array.isArray(ids) && ids.length === 10, mk.text.slice(0, 200))) return;
  const p = await ctx.call('manage_conventions', { action: 'record_precedent', kind: 'intent', text: 'relai-smoke 89: this rectangle stays as it is.', refs: { nodes: [ids[0]] } }, { note: 'precedent on the first rectangle' });
  const pid = p.json?.id ?? p.json?.precedent?.id ?? (p.text.match(/"id":\s*"([^"]+)"/) || [])[1];
  ctx.check('precedent recorded', !p.isError && pid, p.text.slice(0, 300));

  await ctx.arm('Next: deleting the ten rectangles (irreversible at RISK). The card should show the precedent "relai-smoke 89 …" — check, then Deny. Go to send it.', async (host) => {
    seen.card = await answerCard(host, false);
  });
  const d = await ctx.call('edit_structure', { operation: 'delete', nodeIds: ids }, { note: 'delete ten, one carries a precedent' });
  ctx.check('the card was denied', d.code === 'denied_by_designer', { code: d.code, outcome: d.outcome });
  await ctx.look('The approval card showed the precedent text before the buttons.', () => ({ ok: /relai-smoke 89/.test(seen.card?.precedent ?? ''), detail: seen.card }));

  const w = await ctx.call('set_properties', { nodeIds: [ids[0]], properties: { opacity: 0.9 } }, { note: 'plain write to the anchored node' });
  const firstKey = w.json ? Object.keys(w.json)[0] : undefined;
  ctx.check('a plain write lists precedents first', firstKey === 'precedents', { firstKey, text: w.text.slice(0, 300) });
  const b = await ctx.batch([{ command: 'set_opacity', params: { nodeId: ids[0], opacity: 0.8 } }], { note: 'batch touching the anchored node' });
  ctx.check('the batch item carries the precedent', /relai-smoke 89/.test(b.text), b.text.slice(0, 400));

  if (pid) await ctx.call('manage_conventions', { action: 'remove_precedent', id: pid }, { note: 'cleanup precedent' });
  await ctx.script(`for (const id of ${JSON.stringify(ids)}) (await figma.getNodeByIdAsync(id))?.remove(); return true;`, { note: 'cleanup rectangles' });
}
