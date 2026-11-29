// 108 (0.8.2). The Japanese panel speaks everyday UI language; Chinese uses the same names.
import { addMemo, panelWords, setLang } from '../lib/designer.mjs';

export const meta = { title: '108 everyday names in the 日 and 中 panel', needs: ['designer: look through the panel in 日 and 中'] };

const KIT = 'relai-smoke-kit';
const KANA_OR_HAN = /[぀-ヿ一-鿿]/;
const KANA = /[぀-ヿ]/;

// Open each window once so its lists are drawn, and collect every word on the way
// The feed keeps each row in the language it was written in, so it is left out
async function tour(host) {
  const p = host.panel();
  const words = [];
  for (const [open, close] of [
    ['openConvModal', 'closeConvModal'],
    ['openRulesetModal', 'closeRulesetModal'],
    ['openMemModal', 'closeMemModal'],
    ['openHistModal', 'closeHistModal'],
    ['openGuardsModal', 'closeGuardsModal'],
  ]) {
    await p.do((o) => {
      window[o]();
      return true;
    }, open);
    await new Promise((r) => setTimeout(r, 400));
    words.push(await panelWords(host, 'a', { skip: ['feed'] }));
    await p.do((c) => {
      window[c]();
      return true;
    }, close);
  }
  return words.join(' ');
}

// What follows the language besides the words: headings, the dial, the tool groups, the scale line
const shape = (host) =>
  host.panel().do(() => ({
    headings: [...document.querySelectorAll('.rule [data-i18n]')].map((e) => e.textContent),
    dial: ['apprOpen', 'apprRisk', 'apprBulk', 'apprAll'].map((id) => document.getElementById(id).textContent),
    groups: [...document.querySelectorAll('#toolsContent [data-i18n]')].map((e) => e.textContent),
    chips: ['relayVal', 'agentVal', 'tokenVal'].map((id) => document.getElementById(id)?.closest('.chip, .stat, div')?.textContent ?? ''),
    scale: t('scale_ghost'),
    aria: [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')),
  }));

export default async function (ctx) {
  const seen = {};
  await ctx.call('manage_rulesets', { action: 'save', name: KIT, conventions: '# relai-smoke kit\n\n- One rule.\n' }, { note: 'a kit for the rule set window' });
  await ctx.call('manage_rulesets', { action: 'link', name: KIT, restore: true }, { note: 'link this file' });
  await ctx.pause('Set the panel to 日 and open each window once (rules, rule sets, memo, history, settings). Go.', async (host) => {
    await addMemo(host, 'relai-smoke 108 memo');
    seen.en = await tour(host);
    await setLang(host, 'ja');
    seen.ja = await tour(host);
    seen.jaShape = await shape(host);
  });
  await ctx.look('The panel says ルールセット, 接続名, メモ, ルール and 保護ページ, and nowhere キット, ルーム, 判例, 規約 or 立入禁止.', () => {
    const missing = ['ルールセット', '接続名', 'メモ', 'ルール', '保護ページ'].filter((w) => !seen.ja.includes(w));
    const found = ['キット', 'ルーム', '判例', '規約', '立入禁止'].filter((w) => seen.ja.includes(w));
    return { ok: missing.length === 0 && found.length === 0, detail: { missing, found } };
  });
  await ctx.look("Headings, the approval card's scale line, the connection chips and the groups of the tool list are in Japanese; OPEN, RISK, BULK and ALL stay as they are.", () => {
    const s = seen.jaShape;
    const english = [...s.headings, ...s.groups, s.scale, ...s.aria].filter((x) => x && !KANA_OR_HAN.test(x) && /[a-z]{3}/i.test(x));
    return { ok: english.length === 0 && s.dial.join() === 'OPEN,RISK,BULK,ALL' && KANA.test(s.scale), detail: { english, dial: s.dial, scale: s.scale } };
  });
  await ctx.pause('Promote a memo to the rule set, and accept a no-go proposal if one is at hand. Go.', async (host) => {
    const p = host.panel();
    await p.click('#memRow');
    await p.do(() => {
      [...document.querySelectorAll('#memList .mem-entry')].find((r) => r.textContent.includes('relai-smoke 108 memo')).querySelector('.mem-del').click();
      return true;
    });
    await p.waitFor(() => true, { timeout: 1000 });
    await new Promise((r) => setTimeout(r, 800));
    await p.do(() => {
      closeMemModal();
      return true;
    });
    const pages = await ctx.call('manage_pages', { action: 'list' }, { note: 'pages' });
    const pageId = (pages.text.match(/"id":\s*"([^"]+)"/) || [])[1];
    await ctx.batch([{ command: 'propose_rule', params: { kind: 'page_guard', reason: 'relai-smoke 108', pageIds: [pageId] } }], { note: 'a no-go proposal' });
    await p.waitFor(() => document.getElementById('proposalCard').classList.contains('show'), { label: 'proposal card' });
    await p.click('#proposalCard .approval-actions .btn:not(.deny)');
    await new Promise((r) => setTimeout(r, 800));
    seen.notices = host.notifications().map((n) => n.text);
  });
  await ctx.look('The Figma notice after promoting (and after accepting a no-go page) is in Japanese.', () => ({ ok: seen.notices.length === 2 && seen.notices.every((n) => KANA.test(n)), detail: seen.notices }));
  await ctx.pause('Switch to 中, then EN. Go.', async (host) => {
    await setLang(host, 'zh');
    seen.zh = await tour(host);
    await setLang(host, 'en');
    // English unchanged: every labelled element shows the English dictionary's words
    seen.enDrift = await host.panel().do(() =>
      [...document.querySelectorAll('[data-i18n]')].filter((e) => I18N.en[e.dataset.i18n] !== undefined && !/[{<]/.test(I18N.en[e.dataset.i18n]) && e.textContent !== I18N.en[e.dataset.i18n]).map((e) => [e.dataset.i18n, e.textContent])
    );
  });
  await ctx.look('Chinese uses the same set of names (规则集 etc.); the English panel is unchanged.', () => {
    const zhMissing = ['规则集'].filter((w) => !seen.zh.includes(w));
    const kana = seen.zh.match(/[\u3040-\u30ff]+/g) ?? [];
    return { ok: zhMissing.length === 0 && kana.length === 0 && seen.enDrift.length === 0, detail: { zhMissing, kana: kana.slice(0, 5), around: seen.zh.match(/.{0,60}[\u3040-\u30ff]+.{0,30}/)?.[0], enDrift: seen.enDrift.slice(0, 5) } };
  });
}
