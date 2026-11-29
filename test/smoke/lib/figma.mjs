// Helpers for the items that only Figma itself can answer (the drivers with meta.fake
// false that real/unattended.mjs runs): the rooms the relay lists, a step the person
// takes that the driver then sees for itself, whether Figma is running or on screen,
// and reading back a PNG Figma exported.
import { spawnSync } from 'node:child_process';
import zlib from 'node:zlib';

/** The rooms join_room (no argument) lists: [{ room, file }]. */
export async function liveRooms(ctx) {
  const r = await ctx.rooms();
  return [...r.text.matchAll(/^- (\S+)(?: — "(.*)")?$/gm)].map((m) => ({ room: m[1], file: m[2] }));
}

/** The room whose plugin is on the named file, or undefined. */
export async function roomOf(ctx, file) {
  return (await liveRooms(ctx)).find((x) => x.file === file)?.room;
}

const stepsOf = new WeakMap();

/**
 * A step the person takes in Figma (close the plugin, quit Figma, hide the window),
 * which the driver then watches for: `until()` is polled until it returns true.
 * real/unattended.mjs shows the message and goes on as soon as `until` holds; the
 * daemon (real/daemon.mjs) waits for `go` as for any pause, then polls. In a dry run
 * (unattended.mjs --dry-run) the runner does `act` on the fake host instead.
 * Returns whether `until` held within timeoutMs.
 */
export async function promptUntil(ctx, { act, message, until, timeoutMs = 15 * 60000, every = 1000 }) {
  const t0 = Date.now();
  const tell = ctx.opts.tell;
  if (tell) await tell(act, message);
  else await ctx.pause(message);
  let ok = false;
  while (Date.now() - t0 < timeoutMs) {
    if (await until().catch(() => false)) {
      ok = true;
      break;
    }
    await ctx.sleep(every);
  }
  if (!stepsOf.has(ctx)) stepsOf.set(ctx, []);
  stepsOf.get(ctx).push({ act, message, ok, waitedMs: Date.now() - t0 });
  ctx.note('person steps', stepsOf.get(ctx));
  return ok;
}

/** Wait until the relay lists (or stops listing) a room. */
export async function waitRoom(ctx, room, present, timeoutMs = 60000) {
  const t0 = Date.now();
  for (;;) {
    const live = (await liveRooms(ctx)).some((x) => x.room === room);
    if (live === present) return true;
    if (Date.now() - t0 >= timeoutMs) return false;
    await ctx.sleep(1000);
  }
}

/** Whether Figma Desktop is running (a dry run asks the runner instead). */
export function figmaRunning(ctx) {
  if (ctx.opts.figmaRunning) return ctx.opts.figmaRunning();
  return spawnSync('pgrep', ['-x', 'Figma']).status === 0;
}

// The window list carries owner names and on-screen state without any extra permission
// (window titles would need screen recording, and are not read).
const WINDOWS_JXA = `ObjC.import('CoreGraphics');
const list = ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo($.kCGWindowListOptionOnScreenOnly, 0))) || [];
JSON.stringify(list.filter((w) => w.kCGWindowOwnerName === 'Figma' && w.kCGWindowLayer === 0).map((w) => w.kCGWindowNumber));`;

/** Figma's on-screen normal windows (empty when hidden or minimized). A dry run asks the runner. */
export function figmaWindowsOnScreen(ctx) {
  if (ctx.opts.figmaWindows) return ctx.opts.figmaWindows();
  const r = spawnSync('osascript', ['-l', 'JavaScript', '-e', WINDOWS_JXA], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`could not list windows: ${r.stderr.trim()}`);
  return JSON.parse(r.stdout.trim() || '[]');
}

/** The first image block of a call's raw result (norm() keeps the text only). */
export function imageOf(r) {
  return r.raw?.content?.find((c) => c.type === 'image');
}

/**
 * Decode a PNG (8-bit RGB or RGBA, not interlaced — what exportAsync writes) far enough
 * to say what it shows: its size, and how many pixels are near a given colour.
 */
export function readPng(base64) {
  const buf = Buffer.from(base64, 'base64');
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let off = 8;
  let width, height, depth, colorType, interlace;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      depth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
  if (depth !== 8 || !bpp || interlace) return { width, height, decoded: false, depth, colorType, interlace };
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const px = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[y * stride + x - bpp] : 0;
      const b = y > 0 ? px[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? px[(y - 1) * stride + x - bpp] : 0;
      let v = src[x];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[y * stride + x] = v & 255;
    }
  }
  const near = ([r, g, b], tol = 40) => {
    let n = 0;
    for (let i = 0; i < px.length; i += bpp) {
      if (bpp === 4 && px[i + 3] < 128) continue;
      if (Math.abs(px[i] - r) <= tol && Math.abs(px[i + 1] - g) <= tol && Math.abs(px[i + 2] - b) <= tol) n++;
    }
    return n / (width * height);
  };
  return { width, height, decoded: true, near };
}
