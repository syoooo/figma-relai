// 102 (0.8.2). A panel action that fails says why in the panel's language; the agent's text stays English.
import { addMemo, setLang } from '../lib/designer.mjs';

export const meta = { title: '102 panel failures in the panel language', needs: ['designer: panel in 日 then 中, a too-long memo, an empty import'] };

const JA = /[぀-ヿ]/; // kana: Japanese, not Chinese
const HAN = /[一-鿿]/;

// Import a rule set file the way the file picker hands it to the panel
const importText = (host, text) =>
  host.panel().do((s) => {
    onRsImportFile({ target: { files: [new File([s], 'kit.md', { type: 'text/markdown' })], value: '' } });
    return true;
  }, text);
const refusal = (host) => host.panel().waitFor(() => document.querySelector('#rulesetList .rs-refusal')?.textContent, { timeout: 5000, label: 'the import failure' });

export default async function (ctx) {
  const long = 'x'.repeat(300);
  const seen = {};
  const r = await ctx.call('manage_conventions', { action: 'record_precedent', kind: 'intent', text: long }, { note: 'agent: precedent over 280 chars' });
  ctx.check('the agent gets an English error', r.isError && /[A-Za-z]{4}/.test(r.text) && !/[぀-ヿ一-鿿]/.test(r.text), r.text.slice(0, 300));
  await ctx.pause('Set the panel to 日. Add a memo note over 280 characters; then in the rule sets window import an empty text, and one with no kit name. Go after.', async (host) => {
    await setLang(host, 'ja');
    seen.memo = await addMemo(host, long);
    await host.panel().do(() => {
      closeMemModal();
      openRulesetModal();
      return true;
    });
    await importText(host, '');
    seen.empty = await refusal(host);
    await importText(host, '- a rule with no kit name\n');
    seen.noName = await host.panel().waitFor((was) => {
      const s = document.querySelector('#rulesetList .rs-refusal')?.textContent;
      return s && s !== was ? s : null;
    }, { timeout: 5000, label: 'the second import failure' }, seen.empty).catch(() => seen.empty);
  });
  await ctx.look('Each failure reads in Japanese under its input or on its card, not English.', () => ({ ok: [seen.memo, seen.empty, seen.noName].every((s) => s && JA.test(s)), detail: seen }));
  await ctx.pause('Switch to 中 and repeat one of them. Go after.', async (host) => {
    await host.panel().do(() => {
      closeRulesetModal();
      return true;
    });
    await setLang(host, 'zh');
    seen.zh = await addMemo(host, long);
  });
  await ctx.look('The failure reads in Chinese.', () => ({ ok: !!seen.zh && HAN.test(seen.zh) && !JA.test(seen.zh), detail: seen.zh }));
}
