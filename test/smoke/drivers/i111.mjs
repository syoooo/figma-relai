// 111 (0.8.3). The Japanese and Chinese panels at 320 px while the MCP server goes away and
// comes back: the connection chip is labelled サーバー / 服务器, its hint follows, the
// "no server" panel and the guide's two steps read in the language, and nothing spills
// past the window. No word for the relay is left on screen.
import { panelWords, say, setLang } from '../lib/designer.mjs';

export const meta = { title: '111 the server chip and hints in 日 and 中 at 320 px' };

const RELAY_WORDS = /relay|リレー|中继/i;

export default async function (ctx) {
  if (ctx.mode === 'real') {
    await ctx.look('At 320 px wide, in 日 and then 中: stop and start the MCP server. The chip reads サーバー / 服务器 with its hint, the no-server panel and the guide\'s two steps read in the language, and nothing wraps badly.');
    return;
  }
  const host = ctx.host;
  const p = () => host.panel('a');
  const fits = () => p().do(() => {
    const over = [...document.querySelectorAll('body *')].filter((el) => el.offsetParent !== null && el.getBoundingClientRect().right > window.innerWidth + 0.5).map((el) => el.id || el.className || el.tagName);
    const chip = document.getElementById('relayVal').parentNode;
    const lh = parseFloat(getComputedStyle(chip).lineHeight) || parseFloat(getComputedStyle(chip).fontSize) * 1.4;
    return { width: window.innerWidth, pageScrolls: document.scrollingElement.scrollWidth > window.innerWidth, over: over.slice(0, 5), chipOneLine: chip.getBoundingClientRect().height < lh * 1.9 + 8 };
  });
  const chip = () => p().do(() => {
    const v = document.getElementById('relayVal');
    return { label: v.parentNode.querySelector('[data-i18n="relay_chip"]').textContent, word: v.lastElementChild.style.display === 'none' ? '' : v.lastElementChild.textContent, title: v.parentNode.title };
  });

  for (const lang of ['ja', 'zh']) {
    await host.closePlugin();
    await host.openPlugin();
    await setLang(host, lang);
    await p().resize(320, 850);
    const want = { chip: await say(host, 'relay_chip'), up: await say(host, 'relay_hint_up'), down: await say(host, 'relay_hint_down'), reconnecting: await say(host, 'relay_reconnecting'), step1: await say(host, 'guide_step1'), step2: await say(host, 'guide_step2'), mcp: await say(host, 'mcp_hint') };
    ctx.check(`${lang}: the chip is labelled ${want.chip}`, want.chip === (lang === 'ja' ? 'サーバー' : '服务器') && (await chip()).label === want.chip, await chip());

    await ctx.stopServer();
    await p().waitFor(() => relayUp !== true, { timeout: 15000, label: 'panel sees the server gone' });
    const down = await chip();
    ctx.check(`${lang}: server down, the chip says it is reconnecting and its hint follows`, down.word === want.reconnecting && down.title === want.down, { down, want });
    const f1 = await fits();
    ctx.check(`${lang}: server down at 320 px, nothing spills and the chip stays on one line`, f1.width === 320 && !f1.pageScrolls && f1.over.length === 0 && f1.chipOneLine, f1);
    const w1 = await panelWords(host);
    ctx.check(`${lang}: server down, no word for the relay on screen`, !RELAY_WORDS.test(w1), w1.match(/.{0,40}(relay|リレー|中继).{0,40}/i)?.[0]);

    await ctx.startServer();
    await p().waitFor(() => relayUp === true, { timeout: 20000, label: 'panel back on the server' });
    const up = await chip();
    ctx.check(`${lang}: server back, the chip is quiet and its hint says connected`, up.word === '' && up.title === want.up, { up, want });

    await p().do(() => {
      if (!document.getElementById('guideContent').classList.contains('open')) toggleGuide();
      return true;
    });
    const guide = await p().do(() => [...document.querySelectorAll('#guideContent li')].slice(0, 2).map((li) => li.innerHTML));
    ctx.check(`${lang}: the guide's two steps are in the language`, guide[0] === want.step1 && guide[1] === want.step2, guide);
    const f2 = await fits();
    ctx.check(`${lang}: server back with the guide open, nothing spills at 320 px`, !f2.pageScrolls && f2.over.length === 0 && f2.chipOneLine, f2);
    const w2 = await panelWords(host);
    ctx.check(`${lang}: server back, no word for the relay on screen`, !RELAY_WORDS.test(w2), w2.match(/.{0,40}(relay|リレー|中继).{0,40}/i)?.[0]);
  }

  // Opened with no server at all: the "no server" panel
  await ctx.stopServer();
  await host.closePlugin();
  await host.openPlugin('a', { waitConnected: false });
  await setLang(host, 'ja');
  await p().resize(320, 850);
  const hint = await p().waitFor(() => (getComputedStyle(document.getElementById('mcpHint')).display !== 'none' ? document.querySelector('#mcpHint .hint-text').innerHTML : null), { timeout: 20000, label: 'no-server panel' });
  ctx.check('ja: opened with no server, the no-server panel reads in Japanese', hint === (await say(host, 'mcp_hint')), hint);
  const f3 = await fits();
  ctx.check('ja: the no-server panel fits 320 px', !f3.pageScrolls && f3.over.length === 0, f3);
  await ctx.startServer();
  await p().waitFor(() => relayUp === true, { timeout: 20000, label: 'panel on the server' });
}
