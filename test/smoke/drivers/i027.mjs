// 27. Conventions: set and get round-trip (unicode and markdown intact), get_document_overview
// carries them, clearing removes them; the panel shows the RULES row.
export const meta = { title: '27 conventions round-trip and the RULES row' };

const DOC = '# 規約 🎨\n- 引号 "double" & \'single\'\n- `code` **bold**\n- 改行\nEND';

export default async function (ctx) {
  const before = await ctx.call('manage_conventions', { action: 'get' }, { note: 'conventions before' });
  const prior = before.json?.content ?? null;
  const set = await ctx.call('manage_conventions', { action: 'set', content: DOC }, { note: 'set conventions' });
  ctx.check('set succeeds', !set.isError, set.text.slice(0, 200));
  const get = await ctx.call('manage_conventions', { action: 'get' }, { note: 'get conventions' });
  ctx.check('get returns the text byte for byte', get.json?.content === DOC, get.json?.content);
  const ov = await ctx.call('get_document_overview', {}, { note: 'overview with conventions' });
  ctx.check('the overview carries them', ov.json?.data?.conventions === DOC && /has conventions/.test(ov.json?.summary ?? ''), ov.text.slice(0, 300));
  await ctx.look('The panel’s RULES row offers “view”, and the window shows the rules as written.', async (host) => {
    const p = host.panel();
    const label = await p.waitFor(() => (conventionsContent ? document.getElementById('convRowVal').textContent.trim() : null), { timeout: 10000, label: 'RULES row with rules' }).catch(() => null);
    await p.click('#convRow');
    const shown = await p.text('#convText');
    await p.do(() => {
      closeConvModal();
      return true;
    });
    return { ok: label === (await p.do(() => t('conventions_view'))) && shown === DOC, detail: { label, shown } };
  });
  await ctx.call('manage_conventions', { action: 'set', content: '' }, { note: 'clear conventions' });
  const ov2 = await ctx.call('get_document_overview', {}, { note: 'overview after clearing' });
  ctx.check('after clearing, the overview has no conventions', ov2.json?.data?.conventions === undefined && !/has conventions/.test(ov2.json?.summary ?? ''), ov2.text.slice(0, 300));
  await ctx.look('The RULES row offers “add” again.', async (host) => {
    const p = host.panel();
    const label = await p.waitFor(() => (!conventionsContent ? document.getElementById('convRowVal').textContent.trim() : null), { timeout: 10000, label: 'RULES row without rules' }).catch(() => null);
    return { ok: label === (await p.do(() => t('rules_add'))), detail: label };
  });
  if (prior) await ctx.call('manage_conventions', { action: 'set', content: prior }, { note: 'restore conventions' });
}
