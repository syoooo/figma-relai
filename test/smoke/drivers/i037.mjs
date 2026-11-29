// 37. A bulk write (10+ nodes) leaves an amber evidence row in the feed and a bulk_write
// event the agent can read (get_events, or riding the next result).
export const meta = { title: '37 bulk write evidence', needs: ['designer: look at the activity feed'] };

export default async function (ctx) {
  const mk = await ctx.script(`const ids = []; for (let i = 0; i < 12; i++) { const r = figma.createRectangle(); r.name = "relai-smoke-37 " + i; r.x = 49500 + i * 40; ids.push(r.id); } return ids;`, { note: '12 rectangles' });
  const ids = mk.json?.result ?? [];
  const w = await ctx.call('set_properties', { nodeIds: ids, properties: { opacity: 0.6 } }, { note: 'one write over 12 nodes' });
  ctx.check('the write applied', !w.isError && w.outcome === 'applied', { code: w.code, text: w.text.slice(0, 200) });
  const g = await ctx.call('get_events', { scope: 'designer' }, { target: false, note: 'get_events' });
  const ev = [...(w.json?.designer_events ?? []), ...(g.json?.designer_events ?? [])].find((e) => e.type === 'bulk_write');
  ctx.check('a bulk_write event reaches the agent, counting the 12 nodes', ev?.count === 12, { onResult: w.json?.designer_events, getEvents: g.text.slice(0, 300) });
  ctx.note('bulkWriteArrivedOn', (w.json?.designer_events ?? []).some((e) => e.type === 'bulk_write') ? 'the write result' : 'get_events');
  await ctx.look('The activity feed has an amber evidence row for the 12-node write.', async (host) => {
    const s = await host.panel().waitFor(() => {
      const row = document.querySelector('#feed .feed-entry.evidence');
      if (!row) return null;
      const probe = (v) => {
        const e = document.createElement('span');
        e.style.color = `var(${v})`;
        document.body.appendChild(e);
        const c = getComputedStyle(e).color;
        e.remove();
        return c;
      };
      return { text: row.querySelector('.cmd').textContent, rowColor: getComputedStyle(row).color, mark: getComputedStyle(row.querySelector('.sq'), '::before').backgroundColor, amber: probe('--amber'), amberDim: probe('--amber-dim'), label: t('evidence_bulk') };
    }, { timeout: 5000, label: 'evidence row' }).catch(() => null);
    return { ok: !!s && s.mark === s.amber && s.rowColor === s.amberDim && s.text.startsWith(s.label) && / · 12$/.test(s.text), detail: s };
  });
  await ctx.script(`for (const id of ${JSON.stringify(ids)}) (await figma.getNodeByIdAsync(id))?.remove(); return true;`, { note: 'cleanup' });
}
