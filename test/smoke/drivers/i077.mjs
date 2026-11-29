// 77 (0.8.0). A long execute_figma result is cut at 40,000 characters with the whole
// JSON in a 0600 file under the state dir; plain rows and nodes come back as in 63.
import fs from 'node:fs';

export const meta = { title: '77 long results go to a local file' };

export default async function (ctx) {
  const r = await ctx.script('return "x".repeat(120000);', { note: '120,000 characters' });
  ctx.check('the text is cut at 40,000', r.text.length <= 40000 + 2000 && r.text.length >= 39000, r.text.length);
  const total = r.meta?.truncated?.total;
  const file = r.meta?.truncated?.file;
  ctx.note('cut notice', { total, file, tail: r.text.slice(-400) });
  ctx.check('truncated.total is the full length and the text names the file', total >= 120000 && r.meta?.truncated?.returned === 40000 && file && r.text.includes(file), r.meta?.truncated);
  if (ctx.mode === 'fake') {
    const ok = file && fs.existsSync(file);
    ctx.check('the named file exists', ok, file);
    if (ok) {
      const st = fs.statSync(file);
      ctx.check('the file is mode 0600', (st.mode & 0o777) === 0o600, (st.mode & 0o777).toString(8));
      const whole = fs.readFileSync(file, 'utf8');
      ctx.check('the file holds the complete result', whole.includes('x'.repeat(120000)), whole.length);
    }
  } else {
    await ctx.look(`The file ${file} holds the complete JSON and is mode 0600 (ls -l).`);
  }
  const row = await ctx.script('return { id: "1:2", type: "FRAME", parent: "0:1", extra: 42 };', { note: 'a row shaped like a node' });
  ctx.check('a row shaped like a node still comes back whole', row.json?.result?.extra === 42, row.text.slice(0, 200));
  const node = await ctx.script('return figma.currentPage;', { note: 'a real node' });
  const n = node.json?.result;
  ctx.check('a real node still comes back as a summary', n?.type === 'PAGE' && n?.id && 'childCount' in n && !('parent' in n), node.text.slice(0, 200));
}
