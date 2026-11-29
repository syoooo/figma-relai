// 66 (0.7.11). Minimized work stays controllable: the compact header shows Stop once it
// is armed and Stop ends the command; an approval card or a no-go proposal expands the
// panel and its buttons work; reopening the plugin opens the normal size.
import { answerCard, waitForCard } from '../lib/designer.mjs';

export const meta = { title: '66 minimized work stays controllable', setup: true };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default async function (ctx) {
  const minimize = (host) => host.panel().click('#minimizeBtn').then(() => sleep(300));
  const isMin = (host) => host.panel().do(() => windowMinimized);
  const seen = {};
  await ctx.arm('Minimize the panel. Next: a 20-second script; press the compact Stop in the header once it shows. Go to start it.', async (host) => {
    await minimize(host);
    seen.compact = await host.panel().waitFor(() => {
      const b = document.getElementById('compactStop');
      return b.classList.contains('busy') && b.offsetParent !== null ? b.textContent : null;
    }, { timeout: 10000, label: 'compact Stop armed' });
    seen.minimizedThen = await isMin(host);
    await host.panel().click('#compactStop');
  });
  const r = await ctx.script('for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 1000)); return "done";', { note: '20 s script, Stop from the compact header', timeoutMs: 60000 });
  ctx.check('the compact header showed Stop while minimized', !!seen.compact && seen.minimizedThen === true, seen);
  ctx.check('Stop reached the command', /designer pressed Stop/.test(r.receipts.join(' ')) || r.code === 'cancel_unconfirmed' || r.code === 'cancelled', { code: r.code, receipts: r.receipts });

  const v = await ctx.makeVar('relai-smoke-66');
  await ctx.arm('Leave the panel minimized. Next: deleting a variable; the card should expand the panel. Press Deny. Go to send it.', async (host) => {
    await waitForCard(host);
    seen.cardExpanded = !(await isMin(host));
    await answerCard(host, false);
  });
  const d = await ctx.call('manage_variables', { action: 'delete', variableId: v }, { note: 'delete while minimized (card)' });
  ctx.check('the card expanded the panel and Deny worked', seen.cardExpanded === true && d.code === 'denied_by_designer', { expanded: seen.cardExpanded, code: d.code });

  await ctx.pause('Minimize the panel again. Go.', (host) => minimize(host));
  const { homePageId, fencedPageId } = ctx.need('homePageId', 'fencedPageId');
  ctx.note('pages', { homePageId, fencedPageId });
  await ctx.arm('Next: a no-go proposal for the current page; it should expand the panel. Decline it. Go to send it.', async (host) => {
    seen.proposal = await host.panel().waitFor(() => (!windowMinimized && document.getElementById('proposalCard').classList.contains('show') ? document.getElementById('proposalCard').textContent.replace(/\s+/g, ' ').trim() : null), { timeout: 15000, label: 'proposal card with the panel expanded' });
    await host.panel().click('#proposalCard .approval-actions .deny');
    seen.denyLabel = true;
  });
  const prop = await ctx.batch([{ command: 'propose_rule', params: { kind: 'page_guard', reason: 'relai-smoke 66', pageIds: [homePageId] } }], { note: 'a no-go proposal while minimized' });
  await ctx.settle();
  ctx.check('the proposal expanded the panel and showed a decline button', !!seen.proposal && !!seen.denyLabel, { seen, text: prop.text.slice(0, 200) });
  const g = await ctx.guards();
  ctx.check('declining left the page open', !ctx.guarded(g, homePageId), g.text.slice(0, 300));

  await ctx.pause('Close the plugin and run it again. Go after it shows connected.', async (host) => {
    await host.closePlugin();
    await host.openPlugin();
  });
  await ctx.look('The plugin opened at its normal 380×850.', (host) => ({ ok: host.runs.a.size.width === 380 && host.runs.a.size.height === 850, detail: host.runs.a.size }));
  await ctx.script(`(await figma.variables.getVariableByIdAsync(${JSON.stringify(v)}))?.remove(); return true;`, { note: 'cleanup variable' });
}
