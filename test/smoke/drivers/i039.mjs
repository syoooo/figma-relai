// 39. A user skill in ~/.figma-relai/skills appears as a user:<name> prompt after a server
// restart; doctor counts it; a file with broken frontmatter is named by doctor and skipped
// by the server.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { makeServer, nodeBin, REPO } from '../lib/mcp.mjs';

export const meta = { title: '39 user skills', gate: false, needs: ['a scratch home directory'] };

const free = (port) =>
  new Promise((res) => {
    const s = net.createServer();
    s.once('error', () => res(false));
    s.listen(port, '127.0.0.1', () => s.close(() => res(true)));
  });

export default async function (ctx) {
  // Its own server on a scratch HOME: skills live under the home directory, not the state dir
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'relai-smoke-39-'));
  const stateDir = path.join(home, '.figma-relai');
  const skills = path.join(stateDir, 'skills');
  const own = makeServer({ port: ctx.host?.relayPort, stateDir, name: 'relai-smoke-39', env: { HOME: home, FIGMA_TOKEN: '' } });
  const prompts = async () => (await own.client.listPrompts()).prompts.map((p) => p.name);
  try {
    await ctx.pause('Quit the MCP client. Go.', () => ctx.stopServer());
    await own.start();
    const before = await prompts();
    ctx.check('no user: prompts to start with', !before.some((n) => n.startsWith('user:')), before);
    await ctx.pause('Add ~/.figma-relai/skills/relai-smoke-skill.md (valid) and broken.md (no frontmatter), then restart the MCP client. Go.', async () => {
      fs.mkdirSync(skills, { recursive: true });
      fs.writeFileSync(path.join(skills, 'relai-smoke-skill.md'), '---\nname: relai-smoke-skill\ndescription: A skill the smoke check adds.\n---\n\nSay hello to the file.\n');
      fs.writeFileSync(path.join(skills, 'broken.md'), 'no frontmatter here\n');
      await own.stop();
      await own.start();
    });
    const after = await prompts();
    ctx.check('the skill appears as user:relai-smoke-skill', after.includes('user:relai-smoke-skill'), after.filter((n) => n.startsWith('user:')));
    ctx.check('the broken file is skipped', after.filter((n) => n.startsWith('user:')).length === 1, after.filter((n) => n.startsWith('user:')));
    const got = await own.client.getPrompt({ name: 'user:relai-smoke-skill' });
    ctx.check('the prompt carries the skill body', JSON.stringify(got).includes('Say hello to the file.'), JSON.stringify(got).slice(0, 200));

    // doctor probes ports 9055-9057; leave that part out where another relay holds them
    const ports = [];
    for (const p of [9055, 9056, 9057]) if (!(await free(p))) ports.push(p);
    if (ports.length) {
      ctx.note('doctorSkipped', `ports ${ports.join(', ')} in use here; doctor would probe them`);
    } else {
      const r = spawnSync(nodeBin(), [`${REPO}/packages/mcp-server/dist/index.js`, 'doctor', '--json'], { env: { ...process.env, HOME: home, FIGMA_RELAI_STATE_DIR: stateDir, FIGMA_TOKEN: '' }, encoding: 'utf8', timeout: 30000 });
      let checks = [];
      try {
        checks = JSON.parse(r.stdout);
      } catch {}
      const s = checks.find((c) => c.check === 'skills');
      ctx.check('doctor counts one skill and one skipped', /^1 user skill\(s\) loaded, 1 skipped$/.test(s?.detail ?? ''), s);
      ctx.check('doctor names the broken file', s?.status === 'warn' && /broken\.md: missing frontmatter/.test(s?.fix ?? ''), s);
    }
  } finally {
    await own.stop().catch(() => {});
    fs.rmSync(home, { recursive: true, force: true });
    await ctx.startServer().catch(() => {});
  }
}
