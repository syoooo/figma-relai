// 3. Figma restart: quit and relaunch Figma, run the plugin → the same room, and the next
// command works without join_room.
import { figmaRunning, promptUntil, waitRoom } from '../lib/figma.mjs';

export const meta = { title: '3 Figma restart keeps the room', fake: false, needs: ['person: quit Figma, relaunch it, run the plugin in the same file'] };

export default async function (ctx) {
  const room = ctx.target.room;
  if (!room) throw new Error('start with --room <room> for this item');
  const before = await ctx.call('get_document_overview', {}, { note: 'read before the restart' });
  ctx.check('a read works before the restart', !before.isError, before.code);
  let quitSeen = false;
  const back = await promptUntil(ctx, {
    act: 'restart-figma',
    message: `Quit Figma (⌘Q), open it again, open "${ctx.target.file}" and run the plugin there. The run goes on by itself once the plugin is back.`,
    until: async () => {
      if (!quitSeen) quitSeen = !figmaRunning(ctx);
      return quitSeen && (await waitRoom(ctx, room, true, 1));
    },
  });
  ctx.check('Figma quit and the plugin came back on the same room', back, { room, quitSeen });
  if (!back) return;
  // No room, no expect_file: the call pairs on its own, as an AI that never called join_room
  const r = await ctx.call('get_document_overview', {}, { target: false, note: 'first call after the restart, no join_room' });
  ctx.check('the first call after the restart works without join_room', !r.isError && r.outcome === 'applied', { code: r.code, outcome: r.outcome, thrown: r.thrown });
  ctx.check('and lands in the same file', r.receipts.some((x) => x.includes(`file "${ctx.target.file}"`)), r.receipts);
}
