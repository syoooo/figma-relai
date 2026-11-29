// 88. A script that reaches across a fence: violations, a pinned script_breach, law-style row; with throw, script_error carries GUARD VIOLATION.
import { feed, say } from '../lib/designer.mjs';

export const meta = { title: '88 script creates a node on a fenced page', setup: true, needs: ['setup', 'designer: look at the feed'] };

const code = (fenced, end) => `const p = await figma.getNodeByIdAsync(${JSON.stringify(fenced)});
  await p.loadAsync();
  const f = relai.autoLayout("VERTICAL");
  f.name = "relai-smoke-88";
  p.appendChild(f);
  ${end}`;

// The breach line the panel words for one node on the fenced page
async function breaches(host) {
  const line = (await say(host, 'breach_guard')).replace('{n}', '1').replace('{pages}', (await say(host, 'q')).replace('{x}', 'relai-smoke-fenced'));
  const rows = await feed(host);
  return { line, notices: rows.filter((x) => x.notice && x.pinned && x.errors.includes(line)), rows: rows.filter((x) => !x.notice && x.cmd === 'execute_code') };
}

export default async function (ctx) {
  const fx = ctx.need('fencedPageId');
  const r = await ctx.script(code(fx.fencedPageId, 'return f.id;'), { note: 'reach across the fence, return' });
  const all = r.texts.join('\n');
  const v = r.json?.violations ?? r.json?.result?.violations;
  ctx.check('the result has violations of kind guard naming the page', /"violations"/.test(all) && /"guard"/.test(all) && /relai-smoke-fenced/.test(all), all.slice(0, 500));
  ctx.note('violations', v);
  await ctx.look("A script_breach notice is pinned in the feed, and the command's row is in law style (vermilion).", async (host) => {
    const b = await breaches(host);
    return { ok: b.notices.length === 1 && b.rows[0]?.law === true && b.rows[0]?.errors.includes(b.line), detail: b };
  });

  const t = await ctx.script(code(fx.fencedPageId, 'throw new Error("relai-smoke 88");'), { note: 'reach across the fence, throw' });
  ctx.check('script_error whose message carries GUARD VIOLATION', t.code === 'script_error' && /GUARD VIOLATION/.test(t.texts.join('\n')), { code: t.code, text: t.texts.join('\n').slice(0, 400) });
  await ctx.look('The same pinned script_breach notice appears for the throwing script.', async (host) => {
    const b = await breaches(host);
    return { ok: b.notices.length === 2, detail: b };
  });
  ctx.note('cleanup', 'two frames named relai-smoke-88 are on relai-smoke-fenced; teardown removes them after the guard is lifted');
}
