// 41. Rooms are per file: the plugin in two files and in a branch of one of them gives
// three rooms, join_room lists each with its file name, and a write sent to a room
// lands in that document only. A branch shares the main file's plugin data, so its
// own room comes from root.name: that is Figma's behaviour, checked in Figma only.
import { liveRooms, promptUntil } from '../lib/figma.mjs';

export const meta = { title: '41 a room per file and per branch', fake: false, needs: ['--file-b, --branch', 'person: run the plugin in file B and in the branch'] };

export default async function (ctx) {
  const { file, room, fileB, branch } = ctx.target;
  if (!room || !fileB) throw new Error('start with --room, --file-b "<name>" (and --branch "<name>") for this item');
  const want = [file, fileB, ...(branch ? [branch] : [])];
  let rooms = [];
  const ok = await promptUntil(ctx, {
    act: 'open-more',
    message: `Keep "${file}" open, and run the plugin in "${fileB}"${branch ? ` and in its branch "${branch}" of "${file}"` : ''} too. The run goes on by itself once ${want.length} plugins are on the relay.`,
    until: async () => {
      rooms = await liveRooms(ctx);
      return want.every((f) => rooms.some((x) => x.file === f));
    },
  });
  ctx.note('rooms listed', rooms);
  ctx.check(`join_room lists ${want.join(', ')} each with its file name`, ok, rooms);
  if (!ok) return;
  if (!branch) ctx.note('branch', 'skipped: no --branch given');
  const byFile = Object.fromEntries(want.map((f) => [f, rooms.find((x) => x.file === f).room]));
  ctx.check('every file has its own room', new Set(Object.values(byFile)).size === want.length, byFile);
  ctx.check(`"${file}" is still on its room`, byFile[file] === room, byFile);
  ctx.saveFx({ roomB: byFile[fileB], ...(branch ? { roomBranch: byFile[branch] } : {}) });

  for (const f of want) {
    const j = await ctx.call('join_room', { room: byFile[f] }, { target: false, note: `join ${f === file ? 'A' : f === fileB ? 'B' : 'the branch'}` });
    ctx.check(`join_room to ${byFile[f]} names "${f}"`, j.text.includes(`— "${f}"`), j.text.slice(0, 200));
  }
  await ctx.call('join_room', { room }, { target: false, note: 'join A again' });

  // One marker per document, sent by room; each document must hold exactly its own
  const made = {};
  for (const f of want) {
    const r = await ctx.call('create_node', { room: byFile[f], expect_file: f, type: 'rectangle', x: 47000, y: 600, width: 10, height: 10, name: 'relai-smoke-041' }, { target: false, note: `marker into ${f === file ? 'A' : f === fileB ? 'B' : 'the branch'}` });
    made[f] = r.json?.id;
    ctx.check(`the marker for "${f}" was written there`, r.outcome === 'applied' && r.receipts.some((x) => x.includes(`file "${f}"`)), r.receipts);
  }
  for (const f of want) {
    const r = await ctx.call('execute_figma', { room: byFile[f], expect_file: f, code: 'return figma.currentPage.findAll((n) => n.name === "relai-smoke-041").map((n) => n.id);', description: 'relai-smoke i041' }, { target: false, note: `markers in ${f === file ? 'A' : f === fileB ? 'B' : 'the branch'}` });
    const ids = r.json?.result ?? [];
    ctx.check(`"${f}" holds only its own marker`, ids.length === 1 && ids[0] === made[f], { ids, own: made[f] });
    if (made[f]) await ctx.call('edit_structure', { room: byFile[f], expect_file: f, operation: 'delete', nodeIds: ids }, { target: false, note: 'cleanup' });
  }
}
