// 94. Errors without toasts: a failing command and a failing precedent note show in the panel, no Figma toast.
import { addMemo, feed } from '../lib/designer.mjs';

export const meta = { title: '94 failures without toasts', needs: ['designer: a too-long memo note in the panel'] };

export default async function (ctx) {
  const r = await ctx.script('throw new Error("relai-smoke 94");', { note: 'failing command' });
  ctx.check('the command failed with script_error', r.code === 'script_error', r.code);
  await ctx.look('No Figma toast appeared for the failed command; its feed row says what failed.', async (host) => {
    const row = (await feed(host)).find((x) => x.cmd === 'execute_code');
    return { ok: host.notifications().length === 0 && row?.st === 'err' && row.errors.some((e) => e.includes('relai-smoke 94')), detail: { toasts: host.notifications(), row } };
  });
  let err;
  await ctx.pause('In the panel, add a memo (precedent) note longer than 280 characters and save it. Go after.', async (host) => {
    err = await addMemo(host, 'relai-smoke 94 '.padEnd(300, 'x'));
  });
  await ctx.look("No Figma toast; the line under the note's input says what failed (in the panel language).", (host) => ({ ok: host.notifications().length === 0 && !!err && err.length > 10, detail: { toasts: host.notifications(), err } }));
}
