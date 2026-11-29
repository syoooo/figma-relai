// 91. Kit refusals stay on the card (two files linked to one kit). Needs --file-b/--room-b.
import { momentCard, pressMoment, say, waitForMoment } from '../lib/designer.mjs';
import { KIT, linkBoth, pushBoth } from '../lib/kit.mjs';

export const meta = { title: '91 refused push stays on the card', files: ['a', 'b'], needs: ['second file (daemon --file-b --room-b)', 'designer: push from the panel in both files, overwrite, pull'] };

const rulesOf = (host, which) => host.file(which).root.getSharedPluginData('relai', 'conventions');

export default async function (ctx) {
  if (!ctx.target.fileB) throw new Error('start the daemon with --file-b "<name>" --room-b <room> for this item');
  const seen = {};
  const lawA = await ctx.call('manage_conventions', { action: 'get' }, { note: 'back up A law' });
  const lawB = await ctx.call('manage_conventions', { action: 'get' }, { target: 'b', note: 'back up B law' });
  ctx.note('lawA', lawA.text);
  ctx.note('lawB', lawB.text);
  const stA = await ctx.call('manage_rulesets', { action: 'status' }, { note: 'A status before' });
  const stB = await ctx.call('manage_rulesets', { action: 'status' }, { target: 'b', note: 'B status before' });
  ctx.note('statusBefore', { a: stA.text, b: stB.text });
  const { s, la, lb } = await linkBoth(ctx);
  ctx.check('kit saved', !s.isError, s.text.slice(0, 200));
  ctx.check('both files linked', !la.isError && !lb.isError, { a: la.text.slice(0, 160), b: lb.text.slice(0, 160) });

  await ctx.pause(`In file A ("${ctx.target.file}"): open the rules window and Push to the kit. Then in file B ("${ctx.target.fileB}"): push too. Go after B's card shows.`, async (host) => {
    Object.assign(seen, await pushBoth(ctx, host));
  });
  await ctx.look("B's card stayed open and names the kit's size, date and the file that last wrote it (A); its three buttons are stacked one per row, Export first.", async (host) => {
    await ctx.sleep(1500);
    const c = await momentCard(host, 'b');
    const tops = c?.buttons.map((b) => b.top) ?? [];
    const kitChars = String(host.machine.storage.get('relai.rulesets') ? '' : '');
    const ok = !!c && c.body.includes(ctx.target.file) && /\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(c.body) && /\d+/.test(c.body) && c.stacked && c.buttons.length === 3 && tops[0] < tops[1] && tops[1] < tops[2] && c.buttons[0].label === (await say(host, 'kit_export_compare', 'b'));
    return { ok, detail: { card: c, kitChars } };
  });
  await ctx.pause('In B, press Overwrite anyway — the first press should only arm it; press again to overwrite. Go after.', async (host) => {
    const before = rulesOf(host, 'a');
    await pressMoment(host, await say(host, 'kit_force', 'b'), 'b');
    seen.armed = await momentCard(host, 'b');
    seen.kitAfterFirst = JSON.stringify(host.machine.storage.get('relai.rulesets') ?? null).includes('Rule from file B');
    await pressMoment(host, await say(host, 'kit_force_sure', 'b'), 'b');
    seen.overwritten = await waitForMoment(host, 'b', { has: (await say(host, 'kit_done_push', 'b')).replace(/\{kit\}/g, KIT) });
    seen.aUntouched = rulesOf(host, 'a') === before;
  });
  await ctx.look('Overwriting took a second click, and the result showed in place.', async (host) => {
    const sure = await say(host, 'kit_force_sure', 'b');
    return { ok: !!seen.armed?.buttons.some((b) => b.label === sure) && seen.kitAfterFirst === false && !!seen.overwritten, detail: { armed: seen.armed, kitAfterFirst: seen.kitAfterFirst, overwritten: seen.overwritten } };
  });
  await ctx.pause("In A: add one line to A's rules in the panel (so A is newer than the kit), then press Pull from the kit. Go after.", async (host) => {
    // The agent writes the line here; the panel shows the rules but does not edit them
    await ctx.call('manage_conventions', { action: 'set', content: '# File A\n\n- Rule from file A.\n- One more line in A.\n' }, { note: 'A gets newer than the kit' });
    // A panel shows each file card once; A already answered its own, so open A's
    // plugin again for the card that leads with A's newer rules
    await host.closePlugin('a');
    await host.openPlugin('a');
    const pull = (await say(host, 'moment_drift_pull')).replace(/\{kit\}/g, KIT);
    seen.driftA2 = await waitForMoment(host, 'a', { has: pull });
    await pressMoment(host, pull, 'a');
    seen.pulled = await waitForMoment(host, 'a', { has: (await say(host, 'kit_done_restore')).replace(/\{kit\}/g, KIT) });
  });
  await ctx.look('Pull overwrote A at once, with the result shown in place (no extra confirm).', (host) => ({ ok: !!seen.pulled && rulesOf(host, 'a').includes('Rule from file B') && !rulesOf(host, 'a').includes('One more line in A'), detail: { pulled: seen.pulled, a: rulesOf(host, 'a') } }));

  await ctx.call('manage_rulesets', { action: 'unlink' }, { note: 'unlink A' });
  await ctx.call('manage_rulesets', { action: 'unlink' }, { target: 'b', note: 'unlink B' });
  await ctx.call('manage_rulesets', { action: 'delete', name: KIT }, { note: 'delete the kit' });
  // content is null when a file had no rules; setting '' puts that back
  const ca = lawA.json ? (lawA.json.conventions ?? lawA.json.content ?? '') : undefined;
  const cb = lawB.json ? (lawB.json.conventions ?? lawB.json.content ?? '') : undefined;
  if (typeof ca === 'string') await ctx.call('manage_conventions', { action: 'set', content: ca }, { note: 'restore A law' });
  if (typeof cb === 'string') await ctx.call('manage_conventions', { action: 'set', content: cb }, { target: 'b', note: 'restore B law' });
  ctx.note('restore', { a: typeof ca, b: typeof cb, hint: 'if not "string", restore by hand from notes.lawA / notes.lawB; relink any kit listed in statusBefore' });
  await ctx.look("Both files' rules are back as they were before this item (and any kit link from statusBefore is back).", async () => {
    const a = await ctx.call('manage_conventions', { action: 'get' }, { note: 'A law after' });
    const b = await ctx.call('manage_conventions', { action: 'get' }, { target: 'b', note: 'B law after' });
    return { ok: a.text === lawA.text && b.text === lawB.text, detail: { a: a.text.slice(0, 200), before: lawA.text.slice(0, 200) } };
  });
}
