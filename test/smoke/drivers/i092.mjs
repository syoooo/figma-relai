// 92. The heal leaves a card after a branch merge wipes the law. Needs a branch merge: guide only.
export const meta = { title: '92 heal card after a branch merge', fake: false, // needs a branch merge in Figma
  needs: ['designer: a branch of a scratch file and a merge — never the working file'] };

export default async function (ctx) {
  const st = await ctx.call('manage_rulesets', { action: 'status' }, { note: 'status before' });
  ctx.note('statusBefore', st.text);
  await ctx.pause('Only on a throwaway file: link it to a kit with autoRestore on, make a branch, merge the branch back (Figma drops the file law). Reopen the plugin on the main file. Go after.');
  await ctx.look('A card names the kit, its date and any skipped seeds, and stays until dismissed.');
  const after = await ctx.call('manage_conventions', { action: 'get' }, { target: false, note: 'law after the heal (current room, no expect_file)' });
  ctx.check('the law is back after the heal', !after.isError && after.text.length > 40, after.text.slice(0, 200));
}
