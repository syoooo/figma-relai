// 29. Scope lock: parentless creates and out-of-scope targets are refused with "Scope lock"
// (batch sub-commands included); execute_figma outside the lock reports SCOPE VIOLATION in
// its warnings, and so does the same script inside batch_execute.
import { select, setScopeLock } from '../lib/designer.mjs';

export const meta = { title: '29 scope lock', needs: ['designer: select a frame, turn the scope lock on and off'] };

export default async function (ctx) {
  const mk = await ctx.script(
    `const f = figma.createFrame(); f.name = "relai-smoke-29-scope"; f.x = 48100; f.resize(200, 200);
     const inside = figma.createRectangle(); inside.name = "relai-smoke-29-inside"; f.appendChild(inside);
     const out = figma.createRectangle(); out.name = "relai-smoke-29-outside"; out.x = 48400;
     return { frame: f.id, inside: inside.id, out: out.id };`,
    { note: 'a frame with a rectangle inside, and one outside' }
  );
  const fx = mk.json?.result ?? {};
  await ctx.pause('Select the frame "relai-smoke-29-scope" and turn 編集範囲を限定 / Limit edits ON. Then go.', async (host) => {
    await select(host, [fx.frame]);
    await setScopeLock(host, true);
  });
  const lockErr = (r) => r.code === 'scope_locked' && /Scope lock/i.test(r.text);
  const c = await ctx.call('create_node', { type: 'rectangle', x: 48700, y: 0, width: 10, height: 10, name: 'relai-smoke-29-parentless' }, { note: 'create without parentId' });
  ctx.check('a parentless create is refused with Scope lock', lockErr(c) && c.outcome === 'not_applied', { code: c.code, text: c.text.slice(0, 200) });
  const ci = await ctx.call('create_node', { type: 'rectangle', parentId: fx.frame, width: 10, height: 10, name: 'relai-smoke-29-child' }, { note: 'create inside the lock' });
  ctx.check('a create inside the locked frame works', !ci.isError, ci.text.slice(0, 200));
  const o = await ctx.call('set_properties', { nodeIds: [fx.out], properties: { opacity: 0.5 } }, { note: 'write outside the lock' });
  ctx.check('a write outside is refused with Scope lock', lockErr(o) && o.outcome === 'not_applied', { code: o.code, text: o.text.slice(0, 200) });
  const b = await ctx.batch([{ command: 'set_opacity', params: { nodeId: fx.inside, opacity: 0.5 } }, { command: 'set_opacity', params: { nodeId: fx.out, opacity: 0.5 } }], { note: 'batch: inside then outside' });
  const subs = JSON.stringify(b.json ?? b.text);
  ctx.check('the batch sub-command outside is refused with Scope lock', /Scope lock/i.test(subs) && (b.items ?? []).some((x) => x.code === 'scope_locked'), { items: b.items, text: b.text.slice(0, 300) });
  const touchOut = `const n = await figma.getNodeByIdAsync(${JSON.stringify(fx.out)}); n.opacity = 0.3; return [n.id];`;
  const s = await ctx.script(touchOut, { note: 'execute_figma writes outside the lock' });
  ctx.check('execute_figma outside the lock reports SCOPE VIOLATION in warnings', (s.json?.warnings ?? []).some((w) => /SCOPE VIOLATION/.test(w)), s.json?.warnings ?? s.text.slice(0, 300));
  const sb = await ctx.batch([{ command: 'execute_code', params: { code: touchOut } }], { note: 'the same script inside batch_execute' });
  ctx.check('inside batch_execute it reports SCOPE VIOLATION too', /SCOPE VIOLATION/.test(JSON.stringify(sb.json ?? sb.text)), sb.text.slice(0, 400));
  await ctx.pause('Turn 編集範囲を限定 OFF. Then go.', (host) => setScopeLock(host, false));
  await ctx.script(`for (const id of ${JSON.stringify([fx.frame, fx.out])}) (await figma.getNodeByIdAsync(id ?? ''))?.remove(); return true;`, { note: 'cleanup' });
}
