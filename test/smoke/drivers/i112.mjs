// 112 (0.8.3). Two files push to one kit in turn; the second is refused, and in Japanese
// the card says in two sentences that it could not send to the kit, and when and from
// which file the kit was updated since this file last synced.
import { momentCard, say, setLang } from '../lib/designer.mjs';
import { KIT, linkBoth, pushBoth } from '../lib/kit.mjs';

export const meta = { title: '112 the Japanese refusal card', files: ['a', 'b'] };

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export default async function (ctx) {
  const lawA = await ctx.call('manage_conventions', { action: 'get' }, { note: 'back up A law' });
  const lawB = await ctx.call('manage_conventions', { action: 'get' }, { target: 'b', note: 'back up B law' });
  const { s, la, lb } = await linkBoth(ctx);
  ctx.check('kit saved and both files linked', !s.isError && !la.isError && !lb.isError, { s: s.text.slice(0, 120), a: la.text.slice(0, 120), b: lb.text.slice(0, 120) });
  const seen = {};
  await ctx.pause(`Switch both panels to 日. In file A push the rules to the kit, then in file B push too. Go after B's card shows.`, async (host) => {
    await setLang(host, 'ja', 'a');
    await setLang(host, 'ja', 'b');
    Object.assign(seen, await pushBoth(ctx, host));
  });
  await ctx.look("B's card says, in two Japanese sentences, that it could not send to the kit, and that file A updated the kit since this file last synced (with the date and the kit's size now).", async (host) => {
    const c = await momentCard(host, 'b');
    const tpl = await say(host, 'kit_lease_by', 'b');
    const re = new RegExp(
      escape(tpl)
        .replace(/\\\{kit\\\}/g, escape(KIT))
        .replace(/\\\{by\\\}/g, escape(ctx.target.file))
        .replace(/\\\{date\\\}/g, '\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}')
        .replace(/\\\{kit_chars\\\}/g, '[\\d,]+')
    );
    const body = c?.body ?? '';
    const sentences = body.split('。').filter((x) => x.trim()).length;
    return { ok: re.test(body) && sentences === 2 && /[぀-ヿ]/.test(body), detail: { body, tpl, sentences } };
  });
  ctx.note('cards', seen);
  await ctx.call('manage_rulesets', { action: 'unlink' }, { note: 'unlink A' });
  await ctx.call('manage_rulesets', { action: 'unlink' }, { target: 'b', note: 'unlink B' });
  await ctx.call('manage_rulesets', { action: 'delete', name: KIT }, { note: 'delete the kit' });
  await ctx.call('manage_conventions', { action: 'set', content: lawA.json?.content ?? '' }, { note: 'restore A law' });
  await ctx.call('manage_conventions', { action: 'set', content: lawB.json?.content ?? '' }, { target: 'b', note: 'restore B law' });
}
