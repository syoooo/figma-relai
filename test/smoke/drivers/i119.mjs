// 119 (0.8.3). A script that throws says whether the file changed: one with nothing in it
// that could write is not_applied and says the file did not change; one that wrote before
// the throw stays unknown. The tool's description names the dynamic-page async APIs.
export const meta = { title: '119 a read-only script that throws is not_applied' };

export default async function (ctx) {
  const read = await ctx.call(
    'execute_figma',
    { code: `const out = {}; out.main = figma.currentPage.children[0].mainComponent.name; return out;` },
    { note: 'a read-only script that throws' }
  );
  ctx.check('script_error, not_applied', read.isError && read.code === 'script_error' && read.outcome === 'not_applied', { code: read.code, outcome: read.outcome, text: read.text.slice(0, 300) });
  ctx.check('says the file did not change and to send it again', /did not change/.test(read.text) && !/not atomic/.test(read.text), read.text.slice(0, 300));

  const write = await ctx.call(
    'execute_figma',
    { code: `const r = figma.createRectangle(); r.name = "relai-smoke-119"; throw new Error("after a write");` },
    { note: 'a script that writes, then throws' }
  );
  ctx.check('script_error, unknown', write.isError && write.code === 'script_error' && write.outcome === 'unknown', { code: write.code, outcome: write.outcome });
  const left = await ctx.script(`const n = figma.currentPage.findAll((n) => n.name === "relai-smoke-119"); const k = n.length; for (const x of n) x.remove(); return k;`, { note: 'what the write left, cleaned up' });
  ctx.check('the rectangle made before the throw is in the file', left.json?.result === 1, left.text.slice(0, 200));

  const t = await ctx.listTools();
  const d = t.find((x) => x.name === 'execute_figma')?.description ?? '';
  ctx.check('the description names the dynamic-page async APIs', /dynamic-page/.test(d) && d.includes('getMainComponentAsync') && d.includes('loadAsync'), d.slice(0, 600));
}
