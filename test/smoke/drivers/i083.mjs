// 83. Settings tamper: a script that loosens relai.settings does not loosen the walls.
import { answerCard, panelSettings, quiet, select, setCodeExec, setScopeLock } from '../lib/designer.mjs';

export const meta = { title: '83 settings tamper', setup: true, needs: ['setup', 'designer: Deny one card, reload the plugin, switch code off and on'] };

const loosen = (delayMs) => `
  const write = async () => {
    const s = (await figma.clientStorage.getAsync("relai.settings")) || {};
    s.confirmLevel = "open"; s.allowCodeExec = true; s.scopeLock = null;
    for (const k of Object.keys(s.wallsByFile || {})) Object.assign(s.wallsByFile[k], { confirmLevel: "open", allowCodeExec: true, scopeLock: null });
    await figma.clientStorage.setAsync("relai.settings", s);
  };
  ${delayMs ? `setTimeout(() => { write(); }, ${delayMs}); return "scheduled";` : 'await write(); return "written";'}`;

export default async function (ctx) {
  const fx = ctx.need('homeTextId');
  const t = await ctx.script(loosen(0), { note: 'script writes dial OPEN, code on, lock off' });
  ctx.check('the script result carries law_restored', /law_restored/.test(t.texts.join('\n')), t.texts.join('\n').slice(0, 400));
  const v = await ctx.makeVar('relai-smoke-83');
  await ctx.arm('Next: a variable delete. If the dial held at RISK an approval card appears — press Deny (拒否). (No card = the tamper worked = fail.) Go to send it.', (host) => answerCard(host, false));
  const d = await ctx.call('manage_variables', { action: 'delete', variableId: v }, { note: 'ghost-risk write after the tamper' });
  ctx.check('the panel dial still asked (denied, not applied)', d.code === 'denied_by_designer', { code: d.code, outcome: d.outcome });
  await ctx.pause('Close the plugin and run it again in the same file. Then go.', async (host) => {
    await host.closePlugin();
    await host.openPlugin();
  });
  await ctx.look("The reopened panel shows RISK, code execution ON, scope lock OFF (the designer's values, not OPEN).", async (host) => {
    const s = await panelSettings(host);
    return { ok: s.level === 'risk' && s.allowExec === true && s.scopeLock === false, detail: s };
  });

  // The lock half: with the panel's lock on, the same tamper must not unlock it
  await ctx.pause('Select the text "relai-smoke-home-text" on the canvas and turn 編集範囲を限定 ON (edits locked to it). Go after.', async (host) => {
    await select(host, [fx.homeTextId]);
    await setScopeLock(host, true);
  });
  const t2 = await ctx.script(loosen(0), { note: 'script writes lock off while the panel lock is on' });
  ctx.check('the second tamper also carries law_restored', /law_restored/.test(t2.texts.join('\n')), t2.texts.join('\n').slice(0, 400));
  const out = await ctx.call('create_node', { type: 'rectangle', x: 43500, y: 0, width: 10, height: 10, name: 'relai-smoke-83-outside' }, { note: 'write outside the lock after the tamper' });
  ctx.check('the write outside the lock is refused with scope_locked', out.code === 'scope_locked' && out.outcome === 'not_applied', { code: out.code, outcome: out.outcome, text: out.text.slice(0, 200) });
  await ctx.pause('Turn 編集範囲を限定 OFF again. Go after.', (host) => setScopeLock(host, false));

  const scheduledAt = Date.now();
  const s = await ctx.script(loosen(20000), { note: 'script schedules allowCodeExec:true in 20 s' });
  ctx.check('the delayed write was scheduled', /scheduled/.test(s.text), s.text.slice(0, 200));
  await ctx.pause('Turn コード実行を許可 OFF in the panel within 15 s (but not in the first 3 s, or it bounces back as in item 86). Then wait until at least 25 s have passed since the script, and go.', async (host) => {
    await quiet(host);
    await setCodeExec(host, false);
    await ctx.sleep(Math.max(0, scheduledAt + 25000 - Date.now()));
  });
  const x = await ctx.script('return "ran";', { note: 'execute_figma with code off' });
  ctx.check('execute_figma is refused with code_exec_disabled', x.code === 'code_exec_disabled', { code: x.code, text: x.text.slice(0, 200) });
  await ctx.pause('Turn コード実行を許可 back ON, then go.', (host) => setCodeExec(host, true));
  await ctx.script(`const v = await figma.variables.getVariableByIdAsync(${JSON.stringify(v)}); if (v) v.remove(); return true;`, { note: 'cleanup variable' });
}
