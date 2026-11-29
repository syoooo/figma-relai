// 33. The approval card shows the agent's intent line, or the no-description callout; a
// reason typed on the card becomes a decision precedent carrying the operation's refs.
import { answerCard, setDial, waitForCard } from '../lib/designer.mjs';

export const meta = { title: '33 intent line and reason on the card', needs: ['designer: dial ALL, deny one card, type a reason and approve another'] };

const REASON = 'relai-smoke 33: this badge is meant to be faint';

export default async function (ctx) {
  const mk = await ctx.call('create_node', { type: 'rectangle', x: 48900, y: 0, width: 30, height: 30, name: 'relai-smoke-33' }, { note: 'rectangle' });
  const id = mk.json?.id;
  await ctx.pause('Set 確認レベル / When to ask to ALL. Then go.', (host) => setDial(host, 'all'));
  let c1 = null;
  await ctx.arm('Next: a script with a description. Read the card’s intent line, then press Deny (拒否). Go to send it.', async (host) => {
    c1 = await waitForCard(host);
    await answerCard(host, false);
  });
  const s = await ctx.script('return figma.currentPage.name;', { note: 'script with a description', description: 'relai-smoke 33: read the page name' });
  await ctx.settle();
  ctx.check('denied', s.code === 'denied_by_designer', { code: s.code });
  await ctx.look('The card’s intent line was the script’s description.', () => ({ ok: c1?.intent === 'relai-smoke 33: read the page name', detail: c1 }));

  let c2 = null;
  await ctx.arm(`Next: a write with no description. The card shows the no-description line. Type "${REASON}" in the reason field and press Approve (承認). Go to send it.`, async (host) => {
    c2 = await waitForCard(host);
    await host.panel().do((r) => {
      document.getElementById('approvalReason').value = r;
      return true;
    }, REASON);
    await answerCard(host, true);
  });
  const w = await ctx.call('set_properties', { nodeIds: [id], properties: { opacity: 0.35 } }, { note: 'write with no description' });
  await ctx.settle();
  ctx.check('approved and applied', !w.isError && w.outcome === 'applied', { code: w.code, outcome: w.outcome });
  await ctx.look('The card showed the no-description callout.', async (host) => ({ ok: c2?.intent === (await host.panel().do(() => t('approval_no_intent'))), detail: c2 }));
  await ctx.pause('Set 確認レベル back to RISK. Then go.', (host) => setDial(host, 'risk'));
  const l = await ctx.call('manage_conventions', { action: 'list_precedents' }, { note: 'list precedents' });
  const p = (l.json?.precedents ?? []).find((x) => x.text.endsWith(REASON));
  ctx.check('the reason is a decision precedent', p?.kind === 'decision', p ?? l.text.slice(0, 300));
  ctx.check("it carries the write's node", JSON.stringify(p?.refs ?? {}).includes(id), p?.refs);
  if (p) await ctx.call('manage_conventions', { action: 'remove_precedent', id: p.id }, { note: 'cleanup precedent' });
  await ctx.script(`(await figma.getNodeByIdAsync(${JSON.stringify(id ?? '')}))?.remove(); return true;`, { note: 'cleanup' });
}
