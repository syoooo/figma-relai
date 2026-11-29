// 81. Wrapped commands ask: ghost-risk at RISK, execute_code at BULK; four-deep nesting refused.
import { answerCard, say, setDial } from '../lib/designer.mjs';

export const meta = { title: '81 wrapped commands ask', setup: true, needs: ['setup', 'designer: Deny two cards, switch the dial'] };

export default async function (ctx) {
  const seen = {};
  const v = await ctx.makeVar('relai-smoke-81');
  await ctx.arm('Next: a batch that deletes a variable. An approval card appears — check its scale line has the ghost-risk tag, then press Deny (拒否). Go to send it.', async (host) => {
    seen.a = await answerCard(host, false);
  });
  const a = await ctx.batch([{ command: 'delete_variable', params: { variableId: v } }], { note: 'batch [delete_variable] at RISK' });
  ctx.check('the card was answered with Deny', a.code === 'denied_by_designer' || a.items?.[0]?.code === 'denied_by_designer', { code: a.code, items: a.items });
  ctx.check('the variable is still there', await ctx.varExists(v));
  await ctx.look('The card showed the ghost-risk tag (ゴースト／ghost-risk) in its scale line.', async (host) => {
    const tags = [await say(host, 'scale_ghost'), (await say(host, 'scale_ghost_n')).replace('{n}', '1')];
    return { ok: !!seen.a && tags.some((t) => seen.a.cmd.includes(t)), detail: seen.a };
  });

  await ctx.pause(
    'Set 確認レベル to BULK. Next: a batch with one execute_code. A card appears — check it says "contains execute_code", then Deny. Go to send it.',
    (host) => setDial(host, 'bulk'),
    async (host) => {
      seen.b = await answerCard(host, false);
    }
  );
  const b = await ctx.batch([{ command: 'execute_code', params: { code: 'return 1;' } }], { note: 'batch [execute_code] at BULK' });
  ctx.check('the execute_code batch was answered with Deny', b.code === 'denied_by_designer' || b.items?.[0]?.code === 'denied_by_designer', { code: b.code, items: b.items });
  await ctx.look('The card said "contains execute_code" (in the panel language).', async (host) => ({ ok: !!seen.b && seen.b.cmd.includes(await say(host, 'scale_code')), detail: seen.b }));
  await ctx.pause('Set 確認レベル back to RISK, then go.', (host) => setDial(host, 'risk'));

  const deep = { command: 'batch_execute', params: { commands: [{ command: 'batch_execute', params: { commands: [{ command: 'batch_execute', params: { commands: [{ command: 'get_document_info', params: {} }] } }] } }] } };
  const c = await ctx.batch([deep], { note: 'batch nested four levels deep' });
  const codes = [c.code, ...(c.items ?? []).map((i) => i.code)];
  ctx.check('a four-deep batch is refused with invalid_params', codes.includes('invalid_params'), { codes, text: c.text.slice(0, 300) });
  await ctx.script(`const v = await figma.variables.getVariableByIdAsync(${JSON.stringify(v)}); if (v) v.remove(); return true;`, { note: 'cleanup variable (no card: a script delete is not ghost-taxed at RISK)' });
}
