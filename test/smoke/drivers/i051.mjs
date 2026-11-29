// 51. The access-token lamp reports validity, not existence: with a garbage token stored the
// lamp is not green, and library discovery reports a permission failure instead of "every
// candidate 404'd". Needs api.figma.com (it answers a garbage token with 401).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeServer } from '../lib/mcp.mjs';

export const meta = { title: '51 a garbage token is not green', needs: ['network to api.figma.com', 'designer: store a garbage token'] };

export default async function (ctx) {
  const mk = await ctx.script(
    `const c = figma.createComponent(); c.name = "relai-smoke-51 library chip"; c.x = 50800;
     const i = c.createInstance(); i.x = 50900; return { comp: c.id, inst: i.id };`,
    { note: 'a component and an instance of it' }
  );
  const fx = mk.json?.result ?? {};
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'relai-smoke-51-'));
  const own = makeServer({ port: ctx.host?.relayPort, stateDir, name: 'relai-smoke-51', env: { FIGMA_TOKEN: 'figd_relai-smoke-not-a-token' } });
  const call = async (tool, args, note) => {
    const t0 = Date.now();
    let res;
    try {
      res = await own.client.callTool({ name: tool, arguments: { room: ctx.target.room, expect_file: ctx.target.file, ...args } }, undefined, { timeout: 120000 });
    } catch (e) {
      res = { thrown: String(e?.message ?? e) };
    }
    const r = ctx.norm(res, Date.now() - t0);
    ctx.note(note, { ms: r.ms, code: r.code, text: r.text.slice(0, 500) });
    return r;
  };
  try {
    await ctx.pause('Store a garbage token (npx figma-relai login, paste "figd_relai-smoke-not-a-token") and restart the MCP client. The file uses one component from a library. Go.', async (host) => {
      // The component stands in for one from a library this file uses
      const comp = host.file().nodes.get(fx.comp);
      comp.remote = true;
      comp.key = 'relai0smoke0remote0component0key0000000';
      await ctx.stopServer();
      await own.start();
      await host.panel().waitFor(() => relayUp === true && tokenPresent !== null, { timeout: 20000, label: 'relay back with token status' });
    });
    await ctx.look('The ACCESS TOKEN lamp is not green and says the token is not valid.', async (host) => {
      const s = await host.panel().waitFor(() => (tokenValid === false ? { lamp: document.getElementById('tokenLamp').className, word: document.getElementById('tokenText').textContent, expired: t('token_expired') } : null), { timeout: 20000, label: 'token checked' }).catch(() => null);
      return { ok: !!s && !/\bon\b/.test(s.lamp) && s.word === s.expired, detail: s };
    });
    const d = await call('get_design_system', { refresh: true }, 'library discovery with the garbage token');
    const note = d.json?.libraryCatalog?.note ?? d.text;
    ctx.check('discovery reports the token was rejected, not "every candidate 404\'d"', /rejected the token|401\/403/.test(note) && !/404'd/.test(note), note.slice(0, 400));
  } finally {
    await own.stop().catch(() => {});
    fs.rmSync(stateDir, { recursive: true, force: true });
    await ctx.startServer().catch(() => {});
    await ctx.call('get_document_overview', {}, { note: 'back on the harness server' }).catch(() => {});
    await ctx.script(`for (const id of ${JSON.stringify([fx.inst, fx.comp])}) (await figma.getNodeByIdAsync(id ?? ''))?.remove(); return true;`, { note: 'cleanup' }).catch(() => {});
  }
}
