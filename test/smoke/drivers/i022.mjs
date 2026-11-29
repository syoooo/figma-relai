// 22. The activity feed: every command shows with its duration and status; clicking a row
// that targets a node selects it on the canvas.
import { feed } from '../lib/designer.mjs';

export const meta = { title: '22 activity feed rows', needs: ['designer: read the feed, click a row'] };

export default async function (ctx) {
  const n = await ctx.call('create_node', { type: 'rectangle', x: 44600, y: 0, width: 30, height: 30, name: 'relai-smoke-22' }, { note: 'rectangle' });
  const id = n.json?.id;
  await ctx.call('set_properties', { nodeIds: [id], properties: { opacity: 0.7 } }, { note: 'a write that targets the node' });
  await ctx.call('set_properties', { nodeIds: ['9999:9999'], properties: { opacity: 0.7 } }, { note: 'a write that fails' });
  await ctx.look('Every row in the activity feed has a duration and a status mark (ok or error).', async (host) => {
    await host.panel().waitFor(() => !document.querySelector('#feed .feed-entry .st.running'), { label: 'rows settled' });
    const rows = (await feed(host)).filter((r) => !r.notice);
    const durs = await host.panel().do(() => [...document.querySelectorAll('#feed .feed-entry:not(.notice) .dur')].map((d) => d.textContent));
    const ok = rows.length >= 4 && durs.length === rows.length && durs.every((d) => /^\d+\.\d+s$/.test(d)) && rows.every((r) => ['ok', 'err', 'shu'].includes(r.st)) && rows.some((r) => r.st === 'err');
    return { ok, detail: { rows: rows.map((r) => [r.cmd, r.st]), durs } };
  });
  await ctx.pause('Click away so nothing is selected, then click the set_opacity row in the activity feed. Go after.', async (host) => {
    host.file().currentPage.selection = [];
    await host.panel().do(() => {
      const row = [...document.querySelectorAll('#feed .feed-entry.clickable')].find((e) => /set_opacity/.test(e.querySelector('.cmd').textContent) && e.querySelector('.st.ok'));
      row.querySelector('.cmd').click();
      return true;
    });
    await ctx.sleep(300);
  });
  const sel = await ctx.script('return figma.currentPage.selection.map((n) => n.id);', { note: 'selection after the click' });
  ctx.check('the clicked row selected its node on the canvas', JSON.stringify(sel.json?.result) === JSON.stringify([id]), sel.json?.result);
  await ctx.script(`(await figma.getNodeByIdAsync(${JSON.stringify(id ?? '')}))?.remove(); return true;`, { note: 'cleanup' });
}
