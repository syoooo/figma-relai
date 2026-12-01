// 8. Designer events: a selection change between two agent commands comes back on the second
// response as designer_events (or get_events returns it).
import { select } from '../lib/designer.mjs';

export const meta = { title: '8 designer events', needs: ['designer: click a node between two commands, twice'] };

export default async function (ctx) {
  const n = await ctx.call('create_node', { type: 'rectangle', x: 44000, y: 0, width: 30, height: 30, name: 'relai-smoke-8' }, { note: 'rectangle to select' });
  const id = n.json?.id;
  await ctx.call('get_events', { scope: 'designer' }, { target: false, note: 'drain earlier events' });
  // Known issue (see item 8 in docs/smoke-checklist.md): a click while the plugin runs the
  // server's opening file-identity probe (get_file_identity, three times without a token) is
  // lost. The designer here clicks once the plugin has answered those and nothing else is running.
  await ctx.pause('Click the rectangle "relai-smoke-8" on the canvas (select it). Then go.', async (host) => {
    await host.runs.a.idle((answered) => (answered.get_file_identity ?? 0) >= 3);
    await select(host, [id]);
  });
  const r = await ctx.script('return figma.currentPage.name;', { note: 'second command (one plugin command)' });
  const ev = (r.json?.designer_events ?? []).find((e) => e.type === 'selection_change');
  ctx.check('the second response carries a selection_change designer event naming the node', !!ev && (ev.nodeIds ?? []).includes(id), r.json?.designer_events ?? r.text.slice(0, 300));

  // The same with a read that the server composes from several plugin commands
  await ctx.pause('Click empty canvas (nothing selected), then the rectangle "relai-smoke-8" again. Then go.', async (host) => {
    await select(host, []);
    await select(host, [id]);
  });
  const o = await ctx.call('get_document_overview', {}, { note: 'second command (composed read)' });
  const g = await ctx.call('get_events', { scope: 'designer' }, { target: false, note: 'get_events after the composed read' });
  const told = o.texts.find((t) => t.includes('"designer_events"')) ?? '';
  ctx.check('the composed read carries the selection change too, in a block of its own', told.includes(id) && !(o.json?.designer_events), { told: told.slice(0, 300), overviewKeys: Object.keys(o.json ?? {}), getEvents: g.text.slice(0, 200) });
  await ctx.script(`(await figma.getNodeByIdAsync(${JSON.stringify(id ?? '')}))?.remove(); return true;`, { note: 'cleanup' });
}
