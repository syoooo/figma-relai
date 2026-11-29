// 32. The panel's memory window: "+ note a precedent" adds an entry, ✕ deletes it, and the
// agent's list_precedents reflects both within one call.
import { addMemo } from '../lib/designer.mjs';

export const meta = { title: '32 notes from the memory window', needs: ['designer: add a note in the memory window, then delete it'] };

const TEXT = 'relai-smoke 32: cards keep 16 px padding';

export default async function (ctx) {
  await ctx.pause(`Open the file memory window (MEMORY row), type "${TEXT}" in the note field and press Enter. Then go.`, async (host) => {
    const err = await addMemo(host, TEXT);
    if (err) throw new Error(`the memory window said: ${err}`);
  });
  const l1 = await ctx.call('manage_conventions', { action: 'list_precedents' }, { note: 'list after adding' });
  const entry = (l1.json?.precedents ?? []).find((p) => p.text === TEXT);
  ctx.check('the next list_precedents has the note', !!entry, l1.text.slice(0, 400));
  await ctx.look('The note shows in the memory window and the MEMORY count went up.', async (host) => {
    const s = await host.panel().do((text) => ({ rows: [...document.querySelectorAll('#memList .mem-entry .mem-text')].map((e) => e.textContent), count: document.getElementById('memCount').textContent }), TEXT);
    return { ok: s.rows.includes(TEXT) && Number(s.count) === s.rows.length, detail: s };
  });
  await ctx.pause('Press ✕ on that note. Then go.', async (host) => {
    await host.panel().do((text) => {
      const row = [...document.querySelectorAll('#memList .mem-entry')].find((e) => e.querySelector('.mem-text').textContent === text);
      [...row.querySelectorAll('.mem-del')].find((b) => b.querySelector('svg')).click();
      return true;
    }, TEXT);
    await ctx.sleep(500);
  });
  const l2 = await ctx.call('manage_conventions', { action: 'list_precedents' }, { note: 'list after deleting' });
  ctx.check('the next list_precedents no longer has it', !l2.isError && !(l2.json?.precedents ?? []).some((p) => p.text === TEXT), l2.text.slice(0, 400));
  await ctx.look('The note is gone from the memory window.', async (host) => {
    const rows = await host.panel().do(() => [...document.querySelectorAll('#memList .mem-entry .mem-text')].map((e) => e.textContent));
    return { ok: !rows.includes(TEXT), detail: rows };
  });
}
