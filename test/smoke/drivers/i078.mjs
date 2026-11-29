// 78. The real panel's Origin passes, web pages do not. Only Figma's iframe sends the
// panel's real Origin, so the driver restarts its server (the relay with it) and checks
// the panel in Figma dials back in with nothing refused; then a web-page Origin is
// refused. Needs this run's server to host the relay (no other Relai session open).
import { WS } from '../lib/mcp.mjs';
import { waitRoom } from '../lib/figma.mjs';

export const meta = { title: "78 Figma's panel Origin passes, a web page's does not", fake: false, needs: ['nothing else on the relay port'] };

const dial = (port, origin) =>
  new Promise((res) => {
    const ws = new WS(`ws://127.0.0.1:${port}`, { origin });
    ws.on('open', () => {
      ws.close();
      res('open');
    });
    ws.on('unexpected-response', (_q, r) => res(`http ${r.statusCode}`));
    ws.on('error', (e) => res(`error ${e.message}`));
  });

export default async function (ctx) {
  const room = ctx.target.room;
  if (!room) throw new Error('start with --room <room> for this item');
  const port = ctx.opts.port ?? 9055;
  const t0 = Date.now();
  await ctx.restartServer();
  const back = await waitRoom(ctx, room, true, 60000);
  const log = ctx.serverLog(t0);
  ctx.check('the panel dialed the new relay and is listed again', back, { room });
  ctx.check('the relay refused nothing from the panel', !/refused a connection from origin/.test(log), log.split('\n').filter((l) => /origin/i.test(l)).slice(0, 5));
  ctx.check("this run's server hosts the relay", log.includes(`Hosting embedded relay on 127.0.0.1:${port}`), log.slice(0, 400));
  const r = await ctx.call('get_document_overview', {}, { note: 'a call through the new relay' });
  ctx.check('a call through it applies', r.outcome === 'applied', r.code);

  const t1 = Date.now();
  const web = await dial(port, 'http://localhost');
  ctx.check('a web page Origin is refused with 403', web === 'http 403', web);
  await ctx.sleep(300);
  ctx.check('and the refusal is logged', /refused a connection from origin http:\/\/localhost/.test(ctx.serverLog(t1)), ctx.serverLog(t1).slice(0, 300));
}
