// 68 (0.8.0), the slow part: an approval card left alone for 120 s is approval_timeout /
// not_applied and the canvas is unchanged.
import { setDial } from '../lib/designer.mjs';

export const meta = { title: '68 approval card left 120 s', slow: true };

export default async function (ctx) {
  await ctx.pause('Set the dial to RISK. Go.', (host) => setDial(host, 'risk'));
  const v = await ctx.makeVar('relai-smoke-68t');
  await ctx.arm('Next card: leave it alone for 120 s. Go to send it.', () => {});
  const t = await ctx.call('manage_variables', { action: 'delete', variableId: v }, { note: 'card: left alone' });
  ctx.check('approval_timeout / not_applied after about 120 s', t.code === 'approval_timeout' && t.outcome === 'not_applied' && t.ms > 115000, { code: t.code, outcome: t.outcome, ms: t.ms });
  ctx.check('the variable is still there', await ctx.varExists(v));
  await ctx.script(`(await figma.variables.getVariableByIdAsync(${JSON.stringify(v)}))?.remove(); return true;`, { note: 'cleanup variable' });
}
