// 64 (0.7.11). token_debt counts every borrow: with 45 component tokens aliasing another
// component's token, the summary's number is borrowCount, it says "(showing 40)", and
// borrowsTruncated is true.
export const meta = { title: '64 token_debt counts every borrow' };

const N = 45;

export default async function (ctx) {
  const mk = await ctx.script(
    `const c = figma.variables.createVariableCollection("relai-smoke-64");
     const m = c.modes[0].modeId;
     const lender = figma.variables.createVariable("Button/relai-smoke-bg", c, "COLOR");
     lender.setValueForMode(m, { r: 0.2, g: 0.4, b: 1, a: 1 });
     const ids = [lender.id];
     for (let i = 0; i < ${N}; i++) {
       const v = figma.variables.createVariable("Card/relai-smoke-" + i, c, "COLOR");
       v.setValueForMode(m, figma.variables.createVariableAlias(lender));
       ids.push(v.id);
     }
     return { collectionId: c.id, n: ids.length };`,
    { note: `${N} tokens borrowing another component's token` }
  );
  const made = mk.json?.result;
  ctx.check(`made ${N + 1} variables`, made?.n === N + 1, mk.text.slice(0, 200));
  const r = await ctx.call('analyze_design', { aspect: 'token_debt' }, { note: 'token_debt' });
  const d = r.json?.data ?? {};
  ctx.note('token_debt', { summary: r.json?.summary, borrowCount: d.borrowCount, listed: d.borrowedTokens?.length, truncated: d.borrowsTruncated, criterion: d.criterion });
  ctx.check(`borrowCount is ${N}`, d.borrowCount === N, d.borrowCount);
  ctx.check('the summary gives borrowCount and says (showing 40)', (r.json?.summary ?? '').startsWith(`${N} borrowed tokens (showing 40)`), r.json?.summary);
  ctx.check('40 are listed and borrowsTruncated is true', d.borrowedTokens?.length === 40 && d.borrowsTruncated === true, { listed: d.borrowedTokens?.length, truncated: d.borrowsTruncated });
  if (made?.collectionId) await ctx.script(`(await figma.variables.getVariableCollectionByIdAsync(${JSON.stringify(made.collectionId)}))?.remove(); return true;`, { note: 'cleanup' });
}
