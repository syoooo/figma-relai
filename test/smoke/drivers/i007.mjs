// 7. The code-execution switch: OFF, execute_figma names the switch; ON, a small script runs and its logs come back.
import { setCodeExec } from '../lib/designer.mjs';

export const meta = { title: '7 code execution switch', needs: ['designer: turn the code execution switch off and on'] };

export default async function (ctx) {
  await ctx.pause('Turn コード実行を許可 / Allow code execution OFF. Then go.', (host) => setCodeExec(host, false));
  const off = await ctx.script('return figma.currentPage.name;', { note: 'script with code off' });
  ctx.check('refused with code_exec_disabled, nothing applied', off.code === 'code_exec_disabled' && off.outcome === 'not_applied', { code: off.code, outcome: off.outcome });
  ctx.check('the error names the switch', /"Allow code execution" toggle/.test(off.text), off.text.slice(0, 300));
  await ctx.pause('Turn it back ON. Then go.', (host) => setCodeExec(host, true));
  const on = await ctx.script('console.log("relai-smoke 7 log line"); return figma.currentPage.name;', { note: 'script with code on' });
  ctx.check('the script runs and returns the page name', !on.isError && typeof on.json?.result === 'string' && on.json.result.length > 0, on.text.slice(0, 200));
  ctx.check('its log comes back', JSON.stringify(on.json?.logs ?? []).includes('relai-smoke 7 log line'), on.json?.logs);
}
