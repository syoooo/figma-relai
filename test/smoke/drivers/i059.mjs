// 59 (0.7.11). A restore into a full memory keeps the law and says what it skipped: with
// the file memory one short of its 200 precedents, restore (agent, link+restore, the
// panel's card and the automatic heal) brings the rules back, writes none of the kit's
// two seed precedents, and the panel gives the skipped count in the same words.
import { pressMoment, say, setDial, waitForMoment } from '../lib/designer.mjs';

export const meta = { title: '59 restore into a full memory', timeoutMs: 8 * 60000 };

const KIT = 'relai-smoke-59';
const LAW = '# relai-smoke 59 kit\n\n- Kit rule for item 59.\n';

export default async function (ctx) {
  await ctx.pause('Set the dial to OPEN (the fill below is one 197-command batch). Go.', (host) => setDial(host, 'open'));
  const lawBefore = await ctx.call('manage_conventions', { action: 'get' }, { note: 'back up the law' });
  // two precedents, promoted into the kit as its seeds, then removed from the file
  const s = await ctx.call('manage_rulesets', { action: 'save', name: KIT, conventions: LAW }, { note: 'save the kit' });
  const l = await ctx.call('manage_rulesets', { action: 'link', name: KIT }, { note: 'link (no restore)' });
  ctx.check('kit saved and linked', !s.isError && !l.isError, { s: s.text.slice(0, 150), l: l.text.slice(0, 150) });
  const seeds = [];
  for (const i of [1, 2]) {
    const p = await ctx.call('manage_conventions', { action: 'record_precedent', kind: 'decision', text: `relai-smoke 59 seed ${i}.` }, { note: `seed ${i}` });
    const id = p.json?.id ?? p.json?.precedent?.id ?? (p.text.match(/"id":\s*"([^"]+)"/) || [])[1];
    const pr = await ctx.call('manage_rulesets', { action: 'promote', id }, { note: `promote seed ${i}` });
    ctx.check(`seed ${i} promoted`, id && !pr.isError, pr.text.slice(0, 150));
    seeds.push(id);
  }
  for (const id of seeds) await ctx.call('manage_conventions', { action: 'remove_precedent', id }, { note: 'take the seed out of the file' });
  // fill the memory to 199 of 200
  const have = async (note) => {
    const r = await ctx.call('manage_conventions', { action: 'list_precedents', limit: 500 }, { note });
    return r.json?.total ?? r.json?.count ?? r.json?.precedents?.length ?? (r.text.match(/relai-smoke 59 fill/g) ?? []).length;
  };
  const n0 = await have('precedents before the fill');
  const fill = Array.from({ length: 199 - n0 }, (_, i) => ({ command: 'record_precedent', params: { kind: 'intent', text: `relai-smoke 59 fill ${i}.`, source: 'chat' } }));
  const f = await ctx.batch(fill, { note: `fill the memory with ${fill.length}`, timeoutMs: 300000 });
  const n1 = await have('precedents after the fill');
  ctx.check('the memory holds 199 precedents', n1 === 199 && f.outcome === 'applied', { n0, n1, outcome: f.outcome, code: f.code });

  const empty = (note) => ctx.call('manage_conventions', { action: 'set', content: '' }, { note });
  const lawNow = async (note) => (await ctx.call('manage_conventions', { action: 'get' }, { note })).text;
  const skippedOk = (r) => r.json?.precedentsSkipped?.count === 2 && r.json?.precedentsSeeded === 0;

  await empty('empty the law (a merge took it)');
  const r1 = await ctx.call('manage_rulesets', { action: 'restore' }, { note: 'restore into the full memory' });
  ctx.check('restore: rules back, no seed written, precedentsSkipped names the two', !r1.isError && skippedOk(r1) && (await lawNow('law after restore')).includes('Kit rule for item 59') && (await have('count after restore')) === 199, r1.text.slice(0, 500));

  await empty('empty the law again');
  await ctx.call('manage_rulesets', { action: 'unlink' }, { note: 'unlink' });
  const r2 = await ctx.call('manage_rulesets', { action: 'link', name: KIT, restore: true }, { note: 'link + restore into the full memory' });
  const r2body = r2.json?.restored && typeof r2.json.restored === 'object' ? { json: r2.json.restored } : r2;
  ctx.check('link + restore: rules back, the two seeds skipped', !r2.isError && skippedOk(r2body) && (await lawNow('law after link + restore')).includes('Kit rule for item 59') && (await have('count after link + restore')) === 199, r2.text.slice(0, 500));

  await empty('empty the law for the panel card');
  const seen = {};
  await ctx.pause('The panel shows a card that the rules went missing: press 復元 / Restore. Go after the result card shows.', async (host) => {
    await host.closePlugin();
    await host.openPlugin();
    const yes = await say(host, 'moment_wound_yes');
    await pressMoment(host, yes);
    const done = (await say(host, 'kit_done_restore')).replace(/\{kit\}/g, KIT);
    seen.card = await waitForMoment(host, 'a', { has: done });
    seen.skipped = (await say(host, 'kit_skipped')).replace('{count}', '2').replace('{limit}', '200');
    await pressMoment(host, await say(host, 'moment_ok'));
  });
  await ctx.look('The restore card says the rules came back and that 2 seed precedents were left out (memory holds 200).', () => ({ ok: !!seen.card?.body.includes(seen.skipped), detail: seen }));

  await ctx.call('manage_rulesets', { action: 'save', name: KIT, autoRestore: true }, { note: 'turn on automatic restore' });
  await empty('empty the law for the heal');
  await ctx.pause('Close the plugin and run it again: the rules heal on their own. Go after the card shows.', async (host) => {
    await host.closePlugin();
    await host.openPlugin();
    seen.skippedHeal = (await say(host, 'kit_skipped')).replace('{count}', '2').replace('{limit}', '200');
    seen.heal = await waitForMoment(host, 'a', { has: seen.skippedHeal });
    await pressMoment(host, await say(host, 'moment_ok'));
  });
  await ctx.look('The automatic heal card gives the same skipped count in the same words.', () => ({ ok: !!seen.heal?.body.includes(seen.skippedHeal), detail: seen.heal }));
  ctx.check('after the heal the rules are back and still no seed was written', (await lawNow('law after the heal')).includes('Kit rule for item 59') && (await have('count after the heal')) === 199);

  // cleanup: the fill, the link, the kit, the law
  const all = await ctx.call('manage_conventions', { action: 'list_precedents', limit: 500 }, { note: 'precedents to clean' });
  const ids = [...all.text.matchAll(/"id":\s*"([^"]+)"[^}]*?relai-smoke 59/g)].map((m) => m[1]);
  if (ids.length) await ctx.batch(ids.map((id) => ({ command: 'remove_precedent', params: { id } })), { note: 'cleanup fill', timeoutMs: 300000 });
  await ctx.call('manage_rulesets', { action: 'unlink' }, { note: 'cleanup unlink' });
  await ctx.call('manage_rulesets', { action: 'delete', name: KIT }, { note: 'cleanup kit' });
  await ctx.call('manage_conventions', { action: 'set', content: lawBefore.json?.content ?? '' }, { note: 'restore the law' });
  await ctx.pause('Set the dial back to RISK. Go.', (host) => setDial(host, 'risk'));
}
