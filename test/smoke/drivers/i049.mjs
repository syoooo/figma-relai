// 49. The scope lock turned on with nothing selected means the current page, and it survives
// a reload of the plugin; the switch still says so.
import { panelSettings, select, setScopeLock } from '../lib/designer.mjs';

export const meta = { title: '49 page scope lock survives a reload', needs: ['designer: clear the selection, turn the lock on, reload the plugin'] };

export default async function (ctx) {
  const mk = await ctx.script(
    `const home = figma.currentPage;
     const p = figma.createPage(); p.name = "relai-smoke-49-other"; await p.loadAsync();
     const away = figma.createRectangle(); away.name = "relai-smoke-49-away"; p.appendChild(away);
     const here = figma.createRectangle(); here.name = "relai-smoke-49-here"; here.x = 49900; home.appendChild(here);
     return { home: home.id, homeName: home.name, other: p.id, away: away.id, here: here.id };`,
    { note: 'a rectangle here and one on another page' }
  );
  const fx = mk.json?.result ?? {};
  await ctx.pause('Click empty canvas so nothing is selected, then turn 編集範囲を限定 / Limit edits ON. Then go.', async (host) => {
    await select(host, []);
    await setScopeLock(host, true);
  });
  const lockLine = (host) => host.panel().do(() => ({ on: document.getElementById('scopeLock').checked, sub: document.getElementById('lockSub').textContent }));
  await ctx.look(`The switch is on and names the page "${fx.homeName}".`, async (host) => {
    const s = await lockLine(host);
    return { ok: s.on && s.sub.includes(fx.homeName), detail: s };
  });
  const here = await ctx.call('set_properties', { nodeIds: [fx.here], properties: { opacity: 0.7 } }, { note: 'write on the current page' });
  ctx.check('a write on the current page goes through', !here.isError && here.outcome === 'applied', { code: here.code, text: here.text.slice(0, 200) });
  const away = await ctx.call('set_properties', { nodeIds: [fx.away], properties: { opacity: 0.7 } }, { note: 'write on the other page' });
  ctx.check('a write on another page is refused with scope_locked', away.code === 'scope_locked' && away.outcome === 'not_applied', { code: away.code, text: away.text.slice(0, 200) });

  await ctx.pause('Close the plugin and run it again in the same file. Then go.', async (host) => {
    await host.closePlugin();
    await host.openPlugin();
  });
  await ctx.look(`After the reload the switch is still on and names "${fx.homeName}".`, async (host) => {
    const s = await lockLine(host);
    const set = await panelSettings(host);
    return { ok: s.on && set.scopeLock && s.sub.includes(fx.homeName), detail: { ...s, set } };
  });
  const away2 = await ctx.call('set_properties', { nodeIds: [fx.away], properties: { opacity: 0.6 } }, { note: 'write on the other page after the reload' });
  ctx.check('after the reload the other page is still refused', away2.code === 'scope_locked', { code: away2.code, text: away2.text.slice(0, 200) });
  await ctx.pause('Turn 編集範囲を限定 OFF. Then go.', (host) => setScopeLock(host, false));
  await ctx.script(`(await figma.getNodeByIdAsync(${JSON.stringify(fx.here ?? '')}))?.remove(); (await figma.getNodeByIdAsync(${JSON.stringify(fx.other ?? '')}))?.remove(); return true;`, { note: 'cleanup' });
}
