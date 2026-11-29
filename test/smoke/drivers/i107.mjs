// 107 (0.8.2). The refused-push card stacks its buttons; ways out are a plain secondary button.
import { momentCard, say } from '../lib/designer.mjs';
import { linkBoth, pushBoth } from '../lib/kit.mjs';

export const meta = { title: '107 stacked card buttons and secondary ways out', files: ['a', 'b'], needs: ['designer: look; the refused-push card comes from item 91'] };

// Move the pointer over an element (a real hover), then read its colours
async function hovered(host, which, selector, index = 0) {
  const p = host.panel(which);
  const box = await p.do((s, i) => {
    const el = document.querySelectorAll(s)[i];
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, selector, index);
  await p.run.view.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x, y: box.y });
  await new Promise((r) => setTimeout(r, 300));
  return p.do((s, i) => {
    const el = document.querySelectorAll(s)[i];
    const cs = getComputedStyle(el);
    return { hover: el.matches(':hover'), color: cs.color, background: cs.backgroundColor, opacity: cs.opacity, cursor: cs.cursor };
  }, selector, index);
}

// Plain secondary: readable (text and background differ), full opacity, not the disabled look
const plain = (s) => !!s && s.opacity === '1' && s.color !== s.background && s.cursor !== 'not-allowed';

export default async function (ctx) {
  const seen = {};
  await ctx.pause('Have the refused-push card from item 91 on screen in file B (and file A linked to the same kit with rules of its own). Go.', async (host) => {
    await linkBoth(ctx);
    Object.assign(seen, await pushBoth(ctx, host));
  });
  await ctx.look('On the refused-push card (item 91), Export to compare, Overwrite anyway and Not now stand one per row, Export on top, no word wrapped onto a second line.', async (host) => {
    const c = await momentCard(host, 'b');
    const labels = [await say(host, 'kit_export_compare', 'b'), await say(host, 'kit_force', 'b'), await say(host, 'moment_later', 'b')];
    const b = c?.buttons ?? [];
    const ok = c?.stacked && b.length === 3 && b.map((x) => x.label).join('|') === labels.join('|') && b[0].top < b[1].top && b[1].top < b[2].top && b.every((x) => !x.wrapped);
    return { ok, detail: c };
  });
  await ctx.look('Not now, Deny on an approval card and Dismiss on a proposal are a plain secondary button (not disabled grey) and stay readable on hover.', async (host) => {
    const later = await hovered(host, 'b', '#momentActions button', 2);
    // The approval card and the proposal card are shown with a request each
    const v = await ctx.makeVar('relai-smoke-107');
    const del = ctx.call('manage_variables', { action: 'delete', variableId: v }, { target: 'b', note: 'a card to look at' });
    await host.panel('b').waitFor(() => document.getElementById('approvalCard').classList.contains('show'), { label: 'approval card' });
    const deny = await hovered(host, 'b', '#approvalCard .approval-actions .deny');
    await host.panel('b').click('#approvalCard .approval-actions .deny');
    await del;
    const pages = await ctx.call('manage_pages', { action: 'list' }, { target: 'b', note: 'pages of B' });
    const pageId = (pages.text.match(/"id":\s*"([^"]+)"/) || [])[1];
    await ctx.batch([{ command: 'propose_rule', params: { kind: 'page_guard', reason: 'relai-smoke 107', pageIds: [pageId] } }], { target: 'b', note: 'a proposal to look at' });
    await host.panel('b').waitFor(() => document.getElementById('proposalCard').classList.contains('show'), { label: 'proposal card' });
    const dismiss = await hovered(host, 'b', '#proposalCard .approval-actions .deny');
    await host.panel('b').do(() => {
      answerProposal(false);
      return true;
    });
    return { ok: [later, deny, dismiss].every((s) => s.hover && plain(s)), detail: { later, deny, dismiss } };
  });
  await ctx.look('A file card whose rules differ from its kit stacks its three choices the same way.', () => {
    const c = seen.driftA;
    const b = c?.buttons ?? [];
    return { ok: c?.stacked && b.length === 3 && b[0].top < b[1].top && b[1].top < b[2].top && b.every((x) => !x.wrapped), detail: c };
  });
}
