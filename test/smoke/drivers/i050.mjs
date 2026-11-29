// 50. Which file and which branch: on a branch, join_room says whose branch it is, and
// manage_comments reads that branch's own pins, not the parent file's. Comments go
// through Figma's REST API, so this half needs FIGMA_TOKEN in the environment (and a
// file that publishes a component, which is how the server learns the file key); the
// panel's file line is left for a person. Run after 41, with the branch's plugin open.
import { roomOf } from '../lib/figma.mjs';

export const meta = { title: '50 a branch is named and reads its own comments', fake: false, needs: ['--branch', 'the branch plugin open (item 41)', 'FIGMA_TOKEN for the comments half'] };

export default async function (ctx) {
  const { file, room, branch } = ctx.target;
  if (!branch) {
    ctx.note('skipped', 'no --branch given');
    return;
  }
  const broom = ctx.fx().roomBranch ?? (await roomOf(ctx, branch));
  ctx.check(`the branch "${branch}" has a plugin on the relay`, !!broom, broom);
  if (!broom) return;
  const on = (args) => ({ room: broom, expect_file: branch, ...args });
  const ov = await ctx.call('get_document_overview', on({}), { target: false, note: 'branch overview' });
  ctx.check('a read on the branch room answers from the branch', !ov.isError && ov.receipts.some((x) => x.includes(`file "${branch}"`)), ov.receipts);
  ctx.note('left for a person', `the panel in the branch names "${branch}" and its file "${file}"`);

  if (!process.env.FIGMA_TOKEN) {
    ctx.note('skipped', 'comments half: FIGMA_TOKEN is not set');
    return;
  }
  const stamp = `relai-smoke 050 ${Date.now().toString(36)}`;
  const add = await ctx.call('manage_comments', on({ action: 'add', message: stamp }), { target: false, note: 'comment on the branch' });
  const cid = add.json?.id ?? add.json?.comment?.id;
  ctx.check('a comment was added on the branch', !add.isError && !!cid, add.text.slice(0, 300));
  try {
    const lb = await ctx.call('manage_comments', on({ action: 'list' }), { target: false, note: 'comments on the branch' });
    ctx.check('the branch list names the branch', String(lb.json?.file ?? '').includes(`branch "${branch}"`), lb.json?.file ?? lb.text.slice(0, 300));
    ctx.check('and holds the new comment', (lb.json?.comments ?? []).some((c) => c.message === stamp), lb.json?.count);
    const la = await ctx.call('manage_comments', { action: 'list' }, { note: 'comments on the main file' });
    ctx.check('the main file list does not name a branch', !!la.json && !String(la.json.file ?? '').includes('branch "'), la.json?.file ?? la.text.slice(0, 300));
    ctx.check('and does not hold the branch comment', !!la.json && !(la.json.comments ?? []).some((c) => c.message === stamp), la.json?.count);
    const j = await ctx.call('join_room', { room: broom }, { target: false, note: 'join the branch' });
    ctx.check(`join_room on the branch says it is a branch of "${file}"`, j.text.includes(`a branch of "${file}"`), j.text.slice(0, 200));
  } finally {
    if (cid) await ctx.call('manage_comments', on({ action: 'delete', commentId: cid }), { target: false, note: 'cleanup: delete the comment' });
    await ctx.call('join_room', { room }, { target: false, note: 'join A again' });
  }
}
