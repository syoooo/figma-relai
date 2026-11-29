// 48. Reading a no-go page is not writing to it: a script that only reads it (page names,
// the guards value, the page's id, a node found on it) is not rejected or flagged.
import { feed } from '../lib/designer.mjs';

export const meta = { title: '48 reading a guarded page', setup: true, needs: ['setup'] };

export default async function (ctx) {
  const fx = ctx.need('fencedPageId', 'fencedTextId');
  const read = (ret) =>
    `const names = figma.root.children.map((p) => p.name);
     const guards = figma.root.getSharedPluginData("relai", "guards");
     const page = await figma.getNodeByIdAsync(${JSON.stringify(fx.fencedPageId)});
     await page.loadAsync();
     const t = page.findOne((n) => n.name === "relai-smoke-fenced-text");
     return ${ret};`;
  const r = await ctx.script(read('{ names, guards, pageId: page.id, found: !!t, text: t && t.characters }'), { note: 'read-only script over the guarded page' });
  const out = r.json?.result ?? {};
  ctx.check('the script runs, applied, with no wall code', !r.isError && r.outcome === 'applied' && !r.code, { code: r.code, outcome: r.outcome, text: r.text.slice(0, 300) });
  ctx.check('it returns the page names, the guards value, the page id and the node it found', out.pageId === fx.fencedPageId && out.found === true && out.names?.includes('relai-smoke-fenced') && String(out.guards).includes(fx.fencedPageId), out);
  ctx.check('no breach or restored-law notice rides the result', !r.json?.law && !r.json?.violations && !/VIOLATION|law_restored/.test(r.text), r.text.slice(0, 400));
  await ctx.look('The script’s feed row is a plain success (no vermilion mark, no breach notice).', async (host) => {
    const rows = await feed(host);
    const row = rows.find((x) => !x.notice && /execute/.test(x.cmd));
    return { ok: !!row && row.st === 'ok' && !row.law && !rows.some((x) => x.notice), detail: rows.slice(0, 3) };
  });
  // Returning a node's id is how a writing script reports what it edited; from a script
  // with nothing in it that could write, the id is what it read
  const withId = await ctx.script(read('{ textId: t && t.id }'), { note: 'read-only script that returns a node id on the guarded page' });
  ctx.check('a read that returns a node id on the guarded page is not a breach', !withId.isError && withId.json?.result?.textId === fx.fencedTextId && !withId.json?.law && !withId.json?.violations && !/VIOLATION/.test(withId.text), { outcome: withId.outcome, law: withId.json?.law, warnings: withId.json?.warnings });
}
