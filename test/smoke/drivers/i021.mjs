// 21. A command that returns a falsy result resolves normally, with no timeout.
export const meta = { title: '21 falsy results' };

export default async function (ctx) {
  for (const [src, want] of [['return 0;', 0], ['return false;', false], ['return "";', ''], ['return null;', null], ['return undefined;', null]]) {
    const r = await ctx.script(src, { note: `falsy: ${src}`, timeoutMs: 15000 });
    ctx.check(`${src} resolves at once with its value`, !r.isError && r.outcome === 'applied' && r.ms < 5000 && r.json && r.json.result === want, { ms: r.ms, outcome: r.outcome, text: r.text.slice(0, 200) });
  }
  const s = await ctx.call('search_nodes', { query: 'relai-smoke-21-no-such-node' }, { note: 'a search that finds nothing' });
  ctx.check('an empty search resolves at once', !s.isError && s.ms < 5000, { ms: s.ms, text: s.text.slice(0, 200) });
}
