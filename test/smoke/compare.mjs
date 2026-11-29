// Compare the shape of what each call returned in two runs of the drivers, typically a
// run against Figma and one against the fake host: per item, calls are paired by their
// note (in order), and for each pair the outcome, error code, number of text blocks and
// the JSON shape of the first block (keys and value types, not values) are compared.
// Usage: node test/smoke/compare.mjs <out dir of run A> <out dir of run B> [--json <file>]
import fs from 'node:fs';
import path from 'node:path';
import { norm } from './lib/ctx.mjs';

const [a, b] = process.argv.slice(2).filter((x) => !x.startsWith('--'));
const ji = process.argv.indexOf('--json');
if (!a || !b) {
  console.error('usage: node compare.mjs <out dir A> <out dir B> [--json <file>]');
  process.exit(2);
}

/** A value's shape: types for leaves, sorted keys for objects, the merged shape of elements for arrays. */
function shape(v, depth = 0) {
  if (depth > 6) return '…';
  if (v === null) return 'null';
  if (Array.isArray(v)) {
    if (!v.length) return '[]';
    const merged = {};
    for (const x of v.slice(0, 20)) {
      const s = shape(x, depth + 1);
      merged[JSON.stringify(s)] = s;
    }
    const all = Object.values(merged);
    return all.length === 1 ? [all[0]] : ['|', ...all];
  }
  if (typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, shape(v[k], depth + 1)]));
  return typeof v;
}

/** Differences between two shapes, as paths. */
function diff(x, y, p = '$', out = []) {
  if (JSON.stringify(x) === JSON.stringify(y)) return out;
  if (x && y && typeof x === 'object' && typeof y === 'object' && !Array.isArray(x) && !Array.isArray(y)) {
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
      if (!(k in x)) out.push(`${p}.${k}: only in B (${JSON.stringify(y[k]).slice(0, 80)})`);
      else if (!(k in y)) out.push(`${p}.${k}: only in A (${JSON.stringify(x[k]).slice(0, 80)})`);
      else diff(x[k], y[k], `${p}.${k}`, out);
    }
    return out;
  }
  if (Array.isArray(x) && Array.isArray(y) && x.length === 1 && y.length === 1) return diff(x[0], y[0], `${p}[]`, out);
  out.push(`${p}: A ${JSON.stringify(x).slice(0, 80)} · B ${JSON.stringify(y).slice(0, 80)}`);
  return out;
}

const summary = (call) => {
  const r = norm(call.res, call.ms);
  return { outcome: r.outcome ?? (r.thrown ? 'thrown' : undefined), code: r.code, blocks: r.texts.length, body: r.json === undefined ? (r.text ? 'text' : 'none') : shape(r.json) };
};

const report = [];
const ids = fs.readdirSync(a).filter((f) => /^[a-z0-9]+\.json$/.test(f) && fs.existsSync(path.join(b, f)));
for (const f of ids.sort()) {
  const ra = JSON.parse(fs.readFileSync(path.join(a, f), 'utf8'));
  const rb = JSON.parse(fs.readFileSync(path.join(b, f), 'utf8'));
  if (!ra.calls || !rb.calls) continue;
  const byNote = (calls) => {
    const m = new Map();
    for (const c of calls) {
      const k = `${c.tool} ${c.note ?? ''}`;
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(c);
    }
    return m;
  };
  const ma = byNote(ra.calls);
  const mb = byNote(rb.calls);
  const item = { id: ra.id, pairs: 0, differ: [], onlyA: [], onlyB: [] };
  for (const [k, ca] of ma) {
    const cb = mb.get(k) ?? [];
    if (!cb.length) item.onlyA.push(k);
    for (let i = 0; i < Math.min(ca.length, cb.length); i++) {
      item.pairs++;
      const sa = summary(ca[i]);
      const sb = summary(cb[i]);
      const d = [];
      for (const key of ['outcome', 'code', 'blocks']) if (sa[key] !== sb[key]) d.push(`${key}: A ${sa[key]} · B ${sb[key]}`);
      diff(sa.body, sb.body, 'body', d);
      if (d.length) item.differ.push({ call: `${k}${ca.length > 1 ? ` #${i + 1}` : ''}`, d });
    }
  }
  for (const k of mb.keys()) if (!ma.has(k)) item.onlyB.push(k);
  report.push(item);
}

for (const it of report) {
  console.log(`${it.id}: ${it.pairs} paired calls, ${it.differ.length} differ${it.onlyA.length ? `, only in A: ${it.onlyA.join('; ')}` : ''}${it.onlyB.length ? `, only in B: ${it.onlyB.join('; ')}` : ''}`);
  for (const x of it.differ) for (const l of x.d) console.log(`  ${x.call} — ${l}`);
}
if (ji >= 0) fs.writeFileSync(process.argv[ji + 1], JSON.stringify(report, null, 2));
