// 84. The panel handler is out of reach of a script.
export const meta = { title: '84 figma.ui.onmessage is undefined to a script' };

export default async function (ctx) {
  const r = await ctx.script('return typeof figma.ui.onmessage;', { note: 'typeof figma.ui.onmessage' });
  ctx.check('typeof figma.ui.onmessage is "undefined"', r.json?.result === 'undefined', r.text.slice(0, 200));
}
