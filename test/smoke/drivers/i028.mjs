// 28. Dial at BULK: a batch of 10+ commands brings the approval card. Approve runs all of it
// (and the call does not time out while the card waits); Deny returns "Denied by designer"
// with nothing applied.
import { answerCard, setDial, waitForCard } from '../lib/designer.mjs';

export const meta = { title: '28 approval card for a bulk batch', needs: ['designer: dial BULK, approve one card after a wait, deny another'] };

export default async function (ctx) {
  const mk = await ctx.script(
    `const ids = []; for (let i = 0; i < 12; i++) { const r = figma.createRectangle(); r.name = "relai-smoke-28 " + i; r.x = 47500 + i * 40; ids.push(r.id); } return ids;`,
    { note: '12 rectangles' }
  );
  const ids = mk.json?.result ?? [];
  const opacities = async (note) => (await ctx.script(`return await Promise.all(${JSON.stringify(ids)}.map(async (id) => (await figma.getNodeByIdAsync(id)).opacity));`, { note })).json?.result ?? [];
  await ctx.pause('Set 確認レベル / When to ask to BULK. Then go.', (host) => setDial(host, 'bulk'));

  let card = null;
  await ctx.arm('Next: a 12-command batch. An approval card appears: wait about 8 s, then press Approve (承認). Go to send it.', async (host) => {
    card = await waitForCard(host).catch((e) => ({ error: String(e) }));
    await ctx.sleep(8000);
    await answerCard(host, true);
  });
  const t0 = Date.now();
  const ok = await ctx.batch(ids.map((id) => ({ command: 'set_opacity', params: { nodeId: id, opacity: 0.4 } })), { note: '12-command batch, approved after a wait' });
  await ctx.settle();
  ctx.check('the card showed for the batch', !!card && !card.error, card);
  ctx.check('approved, the whole batch ran', !ok.isError && Array.isArray(ok.json) && ok.json.length === 12 && ok.json.every((x) => x.success), { outcome: ok.outcome, text: ok.text.slice(0, 200) });
  ctx.check('the call waited for the card instead of timing out', Date.now() - t0 >= 7000 && ok.code !== 'timeout', { ms: Date.now() - t0, code: ok.code });

  await ctx.arm('Next: the same batch again. Press Deny (拒否) on the card. Go to send it.', (host) => answerCard(host, false));
  const no = await ctx.batch(ids.map((id) => ({ command: 'set_opacity', params: { nodeId: id, opacity: 0.9 } })), { note: '12-command batch, denied' });
  await ctx.settle();
  ctx.check('denied: "Denied by designer", nothing applied', no.code === 'denied_by_designer' && no.outcome === 'not_applied' && /Denied by designer/.test(no.text), { code: no.code, outcome: no.outcome, text: no.text.slice(0, 200) });
  // BULK also stops every execute_figma, so the canvas is read once the dial is back at RISK
  await ctx.pause('Set 確認レベル back to RISK. Then go.', (host) => setDial(host, 'risk'));
  const after = await opacities('opacities after both batches');
  ctx.check('the canvas has the approved batch and not the denied one', after.length === 12 && after.every((o) => Math.abs(o - 0.4) < 0.01), after);
  await ctx.script(`for (const id of ${JSON.stringify(ids)}) (await figma.getNodeByIdAsync(id))?.remove(); return true;`, { note: 'cleanup' });
}

