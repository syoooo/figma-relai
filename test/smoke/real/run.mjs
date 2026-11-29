// Client for daemon.mjs (the drivers against Figma).
//   node run.mjs <id> [<id> ...]   queue drivers (i080 ... i110, setup, teardown) and follow them
//   node run.mjs go [ok|ng] [note]  answer the pause that is waiting, then keep following
//   node run.mjs status             what is running, waiting, done
//   node run.mjs stop               stop the daemon (and its MCP server)
//   --work <dir>                     the daemon's --work (default test/smoke/real/work)
// It returns when every queued driver is done (exit 0) or when one waits for the
// designer (exit 10, the prompt printed on the last line). Answer with `go` to go on.
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const wi = argv.indexOf('--work');
const D = path.resolve(wi >= 0 ? argv.splice(wi, 2)[1] : path.join(path.dirname(new URL(import.meta.url).pathname), 'work'));
const [cmd, ...rest] = argv;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const outDir = path.join(D, 'out');
const pending = path.join(D, 'pending.json'); // ids this client is following

if (!cmd) {
  console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(0, 8).join('\n'));
  process.exit(1);
}
if (cmd === 'stop') {
  fs.writeFileSync(path.join(D, 'stop'), '');
  console.log('stop requested');
  process.exit(0);
}
if (!fs.existsSync(path.join(D, 'daemon.json'))) {
  console.error('daemon is not running: start it first (see ../README.md)');
  process.exit(2);
}
const following = () => {
  try {
    return JSON.parse(fs.readFileSync(pending, 'utf8'));
  } catch {
    return [];
  }
};
const pausing = () =>
  fs.readdirSync(outDir).filter((f) => f.endsWith('.pause.json')).map((f) => [f.replace('.pause.json', ''), JSON.parse(fs.readFileSync(path.join(outDir, f), 'utf8'))]);

if (cmd === 'status') {
  for (const id of following()) {
    const f = path.join(outDir, `${id}.json`);
    const r = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
    console.log(`${id}: ${r ? `${r.status} ${r.summary ?? ''}` : 'queued'}`);
  }
  for (const [id, p] of pausing()) console.log(`WAITING ${id} (${p.kind}): ${p.message}`);
  process.exit(0);
}

if (cmd === 'go') {
  const waiting = pausing();
  if (!waiting.length) {
    console.error('nothing is waiting');
    process.exit(3);
  }
  const [id, p] = waiting[0];
  const verdict = p.kind === 'look' ? rest[0] : undefined;
  if (p.kind === 'look' && !['ok', 'ng'].includes(verdict)) {
    console.error(`${id} asks for a verdict: node run.mjs go ok|ng [note]`);
    process.exit(4);
  }
  const note = (p.kind === 'look' ? rest.slice(1) : rest).join(' ') || undefined;
  fs.writeFileSync(path.join(D, 'go', id), JSON.stringify({ verdict, note }));
  await sleep(800);
} else {
  const ids = [cmd, ...rest];
  const stamp = Date.now();
  ids.forEach((id, i) => {
    fs.rmSync(path.join(outDir, `${id}.json.done`), { force: true });
    fs.writeFileSync(path.join(D, 'queue', `${stamp}-${String(i).padStart(2, '0')}-${id}.json`), JSON.stringify({ id }));
  });
  fs.writeFileSync(pending, JSON.stringify(ids));
}

// Follow until all done or one is waiting for the designer
const seen = new Set();
for (;;) {
  for (const id of following()) {
    if (!seen.has(id) && fs.existsSync(path.join(outDir, `${id}.json.done`))) {
      seen.add(id);
      const r = JSON.parse(fs.readFileSync(path.join(outDir, `${id}.json`), 'utf8'));
      console.log(`DONE ${id}: ${r.status} ${r.summary}${r.error ? ` — ${r.error.split('\n')[0]}` : ''}`);
      for (const c of r.checks.filter((c) => !c.ok)) console.log(`  FAIL ${c.label}${c.detail ? ` :: ${c.detail.slice(0, 300)}` : ''}${c.note ? ` :: ${c.note}` : ''}`);
    }
  }
  if (following().every((id) => seen.has(id))) process.exit(0);
  const w = pausing();
  if (w.length) {
    const [id, p] = w[0];
    console.log(`${p.kind === 'look' ? 'LOOK' : 'PAUSE'} ${id}: ${p.message}`);
    console.log(p.kind === 'look' ? '→ node run.mjs go ok|ng [note]' : '→ node run.mjs go');
    process.exit(10);
  }
  await sleep(500);
}
