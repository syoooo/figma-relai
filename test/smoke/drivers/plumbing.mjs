// Checks the pause / look / restart plumbing without Figma (used by the offline self-run).
export const meta = { title: 'plumbing: pause, look, server restart', gate: false, fake: false };

export default async function (ctx) {
  await ctx.pause('plumbing pause: go');
  await ctx.look('plumbing look: answer ok');
  const pid0 = (await ctx.listTools()).length;
  await ctx.restartServer();
  const pid1 = (await ctx.listTools()).length;
  ctx.check('the server answers after a restart', pid0 === 33 && pid1 === 33, [pid0, pid1]);
}
