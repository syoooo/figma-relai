// 38. analyze_design voice, readiness and ghosts answer on the current page; the ghosts
// criterion names the live-list rule; validate_design_rules has an advisory voice_drift that never fails the run.
export const meta = { title: '38 voice, readiness, ghosts and voice_drift' };

export default async function (ctx) {
  const mk = await ctx.script(
    `const f = figma.createFrame(); f.name = "relai-smoke-38"; f.x = 46900; f.resize(300, 200); f.layoutMode = "VERTICAL"; f.itemSpacing = 8; f.paddingTop = 16; f.cornerRadius = 8;
     for (const [r, s] of [[8, 8], [8, 16], [12, 13]]) { const k = figma.createFrame(); k.cornerRadius = r; k.itemSpacing = s; k.layoutMode = "HORIZONTAL"; f.appendChild(k); }
     return f.id;`,
    { note: 'a frame with a few radii and spacings' }
  );
  const frame = mk.json?.result;
  const voice = await ctx.call('analyze_design', { aspect: 'voice' }, { note: 'voice' });
  ctx.check('voice answers for the current page', !voice.isError && /Voice of/.test(voice.json?.summary ?? voice.text), voice.text.slice(0, 300));
  const ready = await ctx.call('analyze_design', { aspect: 'readiness' }, { note: 'readiness' });
  ctx.check('readiness gives a score', !ready.isError && /Agent-readiness: \d+\/100/.test(ready.json?.summary ?? ready.text), ready.text.slice(0, 300));
  const ghosts = await ctx.call('analyze_design', { aspect: 'ghosts' }, { note: 'ghosts' });
  ctx.check('ghosts answers on the current page', !ghosts.isError && /ghost/i.test(ghosts.json?.summary ?? ''), ghosts.text.slice(0, 300));
  ctx.check('its criterion line names the live-list rule', /live list|live-list|local list|getLocal/i.test(ghosts.text), ghosts.text.slice(0, 800));
  const v = await ctx.call('validate_design_rules', { nodeId: frame }, { note: 'validate_design_rules' });
  const drift = (v.json?.data?.results ?? []).find((r) => r.rule === 'voice_drift');
  ctx.check('validate_design_rules has a voice_drift rule', !!drift, (v.json?.data?.results ?? []).map((r) => r.rule));
  ctx.check('voice_drift is advisory and does not fail the run', !!drift && drift.passed === true && drift.severity !== 'error', drift);
  await ctx.script(`(await figma.getNodeByIdAsync(${JSON.stringify(frame ?? '')}))?.remove(); return true;`, { note: 'cleanup' });
}
