// 109 (0.8.2). manage_rulesets names the kit the way the panel does in each language.
export const meta = { title: '109 manage_rulesets names the kit per language', gate: false };

export default async function (ctx) {
  const t = await ctx.listTools();
  const d = t.find((x) => x.name === 'manage_rulesets')?.description ?? '';
  ctx.check('names ルールセット and 规则集', d.includes('ルールセット') && d.includes('规则集'), d.slice(0, 400));
  ctx.check('says where the KITS window opens', /KITS window/.test(d), d.slice(0, 400));
  ctx.check('no "call it a kit" and no KIT row', !/call it a kit/i.test(d) && !/KIT row/.test(d), d.slice(0, 400));
}
