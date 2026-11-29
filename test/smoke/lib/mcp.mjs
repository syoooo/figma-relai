// The MCP server under test (packages/mcp-server/dist/index.js), run over stdio as an
// AI client would run it. Its stderr (the relay's log) is kept for drivers that time
// what the relay saw.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';

export const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const SDK = `${REPO}/packages/mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client`;
const { Client } = await import(`${SDK}/index.js`);
const { StdioClientTransport } = await import(`${SDK}/stdio.js`);
export const WS = createRequire(`${REPO}/packages/mcp-server/package.json`)('ws');
export const SERVER_VERSION = JSON.parse(fs.readFileSync(`${REPO}/packages/mcp-server/package.json`, 'utf8')).version;

/** Node runs the server, as `npx figma-relai` does; RELAI_SMOKE_NODE picks one. */
export function nodeBin() {
  if (process.env.RELAI_SMOKE_NODE) return process.env.RELAI_SMOKE_NODE;
  if (!process.versions.bun) return process.execPath;
  const w = spawnSync('which', ['node'], { encoding: 'utf8' });
  return w.status === 0 ? w.stdout.trim() : process.execPath;
}

/**
 * A restartable server. port: the relay port (omitted = 9055). stateDir: FIGMA_RELAI_STATE_DIR.
 * onLog(text): every stderr chunk. entry: another build's dist/index.js (default: this one).
 */
export function makeServer({ port, stateDir, name = 'relai-smoke', env = {}, onLog = () => {}, entry = `${REPO}/packages/mcp-server/dist/index.js` }) {
  const lines = []; // [{ts, text}]
  const server = { client: null, pid: null, transport: null, lines };
  server.start = async () => {
    const transport = new StdioClientTransport({
      command: nodeBin(),
      args: [entry, ...(port ? [`--port=${port}`] : [])],
      env: { ...process.env, FIGMA_RELAI_STATE_DIR: stateDir, ...env },
      stderr: 'pipe',
    });
    transport.stderr?.on('data', (d) => {
      const text = String(d);
      lines.push({ ts: Date.now(), text });
      if (lines.length > 20000) lines.splice(0, 5000);
      onLog(text);
    });
    const client = new Client({ name, version: '0.0.0' });
    await client.connect(transport);
    Object.assign(server, { client, transport, pid: transport.pid, startedAt: Date.now() });
    return client.getServerVersion();
  };
  server.stop = async () => {
    const c = server.client;
    server.client = null;
    if (c) await c.close().catch(() => {});
  };
  server.log = (sinceTs) => lines.filter((l) => l.ts >= sinceTs).map((l) => l.text).join('');
  server.logAt = (sinceTs, re) => lines.find((l) => l.ts >= sinceTs && re.test(l.text))?.ts;
  return server;
}
