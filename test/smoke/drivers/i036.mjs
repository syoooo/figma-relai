// 36. The four dial stops. OPEN lets a variable delete through silently; RISK stops it
// (ghost-risk on the card); BULK also stops execute_figma and a batch wrapping a single
// execute_figma; ALL stops a single-node write and every execute_figma, even a read; a batch
// of reads at ALL does not ask. Settings saved before the dial existed migrate to the right stop.
import { answerCard, panelSettings, setDial, waitForCard } from '../lib/designer.mjs';

export const meta = { title: '36 dial stops and the legacy migration', needs: ['designer: move the dial through four stops, deny the cards, reopen the plugin'] };

export default async function (ctx) {
  const mk = await ctx.call('create_node', { type: 'rectangle', x: 49200, y: 0, width: 30, height: 30, name: 'relai-smoke-36' }, { note: 'rectangle' });
  const rect = mk.json?.id;
  // One send: a card is denied when it appears; reports whether one did
  const send = async (label, wantCard, fn) => {
    let card = null;
    await ctx.arm(`Next: ${label}. ${wantCard ? 'A card appears: press Deny (拒否).' : 'No card should appear (if one does, press Deny).'} Go to send it.`, async (host) => {
      card = await waitForCard(host, { timeout: wantCard ? 20000 : 3000 }).catch(() => null);
      if (card) await answerCard(host, false);
    });
    const r = await fn();
    await ctx.settle();
    const asked = !!card || r.code === 'denied_by_designer';
    ctx.check(`${label}: ${wantCard ? 'asks' : 'does not ask'}`, asked === wantCard, { code: r.code, outcome: r.outcome, card: card?.cmd });
    return { r, card };
  };

  await ctx.pause('Set 確認レベル to OPEN. Then go.', (host) => setDial(host, 'open'));
  const v1 = await ctx.makeVar('relai-smoke-36-open');
  const o = await send('OPEN: delete a variable', false, () => ctx.call('manage_variables', { action: 'delete', variableId: v1 }, { note: 'OPEN: delete variable' }));
  ctx.check('OPEN: the delete went through', !o.r.isError && o.r.outcome === 'applied', o.r.text.slice(0, 200));

  await ctx.pause('Set 確認レベル to RISK. Then go.', (host) => setDial(host, 'risk'));
  const v2 = await ctx.makeVar('relai-smoke-36-risk');
  const r = await send('RISK: delete a variable', true, () => ctx.call('manage_variables', { action: 'delete', variableId: v2 }, { note: 'RISK: delete variable' }));
  await ctx.look('The RISK card was tagged ghost-risk.', async (host) => ({ ok: !!r.card && r.card.cmd.includes(await host.panel().do(() => t('scale_ghost'))), detail: r.card }));
  await send('RISK: a script', false, () => ctx.script('return 1;', { note: 'RISK: script' }));

  await ctx.pause('Set 確認レベル to BULK. Then go.', (host) => setDial(host, 'bulk'));
  await send('BULK: a script', true, () => ctx.script('return 1;', { note: 'BULK: script' }));
  await send('BULK: a batch wrapping one script', true, () => ctx.batch([{ command: 'execute_code', params: { code: 'return 1;' } }], { note: 'BULK: batch of one script' }));
  await send('BULK: a single-node write', false, () => ctx.call('set_properties', { nodeIds: [rect], properties: { opacity: 0.9 } }, { note: 'BULK: single write' }));

  await ctx.pause('Set 確認レベル to ALL. Then go.', (host) => setDial(host, 'all'));
  await send('ALL: a single-node write', true, () => ctx.call('set_properties', { nodeIds: [rect], properties: { opacity: 0.8 } }, { note: 'ALL: single write' }));
  await send('ALL: a script that only reads', true, () => ctx.script('return figma.currentPage.name;', { note: 'ALL: read-only script' }));
  const reads = await send('ALL: a batch of reads', false, () => ctx.batch([{ command: 'get_node_info', params: { nodeId: rect } }, { command: 'get_document_info', params: {} }], { note: 'ALL: batch of reads' }));
  ctx.check('ALL: the batch of reads ran', !reads.r.isError, reads.r.text.slice(0, 200));

  await ctx.pause('Set 確認レベル back to RISK. Then go.', (host) => setDial(host, 'risk'));

  // Pre-dial settings: requireApproval "bulk" meant "ask for bulk"; nothing else saved.
  // Only the fake host can write the old format into plugin storage.
  if (ctx.mode === 'fake') {
    await ctx.pause('Close the plugin. Open the plugin again, then go.', async (host) => {
      await host.closePlugin();
      host.machine.storage.set('relai.settings', { requireApproval: 'bulk', allowCodeExec: true });
      await host.openPlugin();
    });
    await ctx.look('After the update the dial shows BULK (migrated from the old "ask for bulk" setting).', async (host) => {
      const s = await panelSettings(host);
      return { ok: s.level === 'bulk', detail: s };
    });
    await ctx.pause('Close the plugin (old settings: high-risk confirmation off) and open it again, then go.', async (host) => {
      await host.closePlugin();
      host.machine.storage.set('relai.settings', { requireApproval: 'off', confirmHighRisk: false, allowCodeExec: true });
      await host.openPlugin();
    });
    await ctx.look('The dial shows OPEN (migrated from "never ask").', async (host) => {
      const s = await panelSettings(host);
      return { ok: s.level === 'open', detail: s };
    });
    await ctx.pause('Set 確認レベル back to RISK. Then go.', (host) => setDial(host, 'risk'));
  }
  await ctx.script(`(await figma.getNodeByIdAsync(${JSON.stringify(rect ?? '')}))?.remove(); for (const id of ${JSON.stringify([v1, v2])}) { const v = await figma.variables.getVariableByIdAsync(id); if (v && (await figma.variables.getLocalVariablesAsync()).some((x) => x.id === id)) v.remove(); } return true;`, { note: 'cleanup' });
}
