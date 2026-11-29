// 5. Presence: with no plugin open since the server started, a command fails at once with
// "No Figma plugin is connected" (not a 30 s wait). Open the plugin: the AGENT lamp lights
// once the agent is in the room.
export const meta = { title: '5 presence', gate: false, needs: ['designer: close the plugin, restart the MCP client, reopen the plugin'] };

export default async function (ctx) {
  await ctx.pause('Close the plugin, then restart the MCP client (so no plugin has been open since it started). Go after.', async (host) => {
    await host.closePlugin();
    await ctx.restartServer();
  });
  const r = await ctx.call('get_document_overview', {}, { target: false, note: 'command with no plugin anywhere' });
  ctx.check('it fails at once', r.isError && r.ms < 5000, { ms: r.ms, code: r.code });
  ctx.check('saying no Figma plugin is connected', /No Figma plugin is connected/.test(r.text), r.text.slice(0, 300));
  await ctx.pause('Open the plugin again. Go once it shows a room.', (host) => host.openPlugin());
  const ok = await ctx.call('get_document_overview', {}, { target: false, note: 'command once the plugin is open' });
  ctx.check('the next command pairs and works', !ok.isError && ok.outcome === 'applied', { code: ok.code, text: ok.text.slice(0, 200) });
  await ctx.look('The AGENT lamp in the panel is lit (the agent is in the room).', async (host) => {
    const p = host.panel();
    const s = await p.waitFor(() => (document.getElementById('agentLamp').className.includes('on') ? { lamp: document.getElementById('agentLamp').className, hint: document.getElementById('agentVal').parentNode.title } : null), { timeout: 10000, label: 'agent lamp on' }).catch(() => null);
    return { ok: !!s && s.hint === (await p.do(() => t('agent_hint_on'))), detail: s };
  });
}
