// 97. Results fit under 50,000 characters: cut text + notice + [relai] line together.
export const meta = { title: '97 cut result stays under 50,000' };

export default async function (ctx) {
  const r = await ctx.script('return Array.from({ length: 3000 }, (_, i) => String(i).padStart(40, "x"));', { note: '3,000 × 40 characters' });
  ctx.check('the result was cut', !!r.meta?.truncated, r.meta?.truncated);
  ctx.check('all text blocks together stay under 50,000', r.totalChars < 50000, r.totalChars);
  ctx.check('the [relai] line is there', r.receipts.length === 1, r.receipts);
}
