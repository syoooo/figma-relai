// 65 (0.7.11). The panel's grip and minimize button: the window follows the grip within
// 320×320 and 960×1200, arrow keys step 20 px (Shift 100), minimize leaves the header
// and restore brings back the size and scroll, connected or not, with the room and the
// feed intact; tooltips follow the language; the size lasts one plugin session.
import { feed, say, setLang } from '../lib/designer.mjs';

export const meta = { title: '65 resize and restore' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default async function (ctx) {
  if (ctx.mode === 'real') {
    await ctx.look('Drag the bottom-right grip both ways: the window follows and stays between 320×320 and 960×1200, content scrolls when small. Arrow keys on the grip move 20 px, Shift 100 px. Minimize leaves only the header; restore returns the size and scroll. Same while disconnected; room and feed stay. EN/日/中 tooltips follow. Reopening the plugin opens 380×850.');
    return;
  }
  const host = ctx.host;
  const run = () => host.runs.a;
  const p = () => host.panel('a');
  const size = () => ({ ...run().size });
  const inner = () => p().do(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const grip = () => p().do(() => {
    const r = document.getElementById('resizeHandle').getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  });
  const cdp = (m, a) => run().view.cdp(m, a);
  const drag = async (dx, dy) => {
    const from = await p().do(() => window.__smoke65.length);
    const g = await grip();
    await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: g.x, y: g.y });
    await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: g.x, y: g.y, button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= 4; i++) {
      await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: g.x + (dx * i) / 4, y: g.y + (dy * i) / 4, button: 'left', buttons: 1 });
      await sleep(50);
    }
    await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: g.x + dx, y: g.y + dy, button: 'left', buttons: 0, clickCount: 1 });
    // The grip posts window-resize as the pointer moves and once more on release, and the
    // plugin answers each with window-state: wait for every answer, up to 3 s
    const t0 = Date.now();
    let seen;
    for (;;) {
      seen = await p().do((i) => window.__smoke65.slice(i), from);
      const asked = seen.filter((e) => e[0] === 'window-resize').length;
      if ((asked && seen.filter((e) => e[0] === 'window-state').length >= asked) || Date.now() - t0 > 3000) break;
      await sleep(50);
    }
    ctx.note(`drag ${dx},${dy}`, { ms: Date.now() - t0, seen });
    return size();
  };
  const key = async (k, shift) => {
    await p().do(() => {
      document.getElementById('resizeHandle').focus();
      return true;
    });
    const code = { ArrowRight: 39, ArrowDown: 40, ArrowLeft: 37, ArrowUp: 38 }[k];
    for (const type of ['rawKeyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: code, modifiers: shift ? 8 : 0 });
    await sleep(400);
    return size();
  };

  // a few feed rows to keep an eye on
  await ctx.call('get_document_overview', {}, { note: 'a row in the feed' });
  // What the panel's pointer events reached, what the grip asked for and what the plugin answered
  await p().do(() => {
    window.__smoke65 = [];
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture']) {
      window.addEventListener(t, (e) => window.__smoke65.push([t, e.target.id || e.target.tagName, Math.round(performance.now())]), true);
    }
    window.addEventListener('message', (e) => {
      const m = e.data?.pluginMessage;
      if (m?.type === 'window-state') window.__smoke65.push(['window-state', m.width, m.height]);
    });
    const post = parent.postMessage.bind(parent);
    parent.postMessage = (m, o) => {
      if (m?.pluginMessage?.type === 'window-resize') window.__smoke65.push(['window-resize', m.pluginMessage.width, m.pluginMessage.height]);
      return post(m, o);
    };
    return true;
  });
  ctx.check('opens at 380×850', JSON.stringify(size()) === JSON.stringify({ width: 380, height: 850 }), size());
  // The grip starts from the page's size, which in Figma is the window's: if the fake host's
  // page comes out smaller, the drags below go wrong for that reason, and this says so
  const opened = await inner();
  ctx.check('the page is as big as the window', opened.w === size().width && opened.h === size().height, { opened, window: size() });
  const big = await drag(150, 100);
  ctx.check('dragging out grows the window with the pointer', big.width === 530 && big.height === 950, big);
  const tiny = await drag(-800, -1200);
  ctx.check('dragging in stops at 320×320', tiny.width === 320 && tiny.height === 320, tiny);
  const scroll = await p().do(() => ({ sh: document.scrollingElement.scrollHeight, ih: window.innerHeight, ov: getComputedStyle(document.documentElement).overflowY }));
  ctx.check('at 320×320 the content scrolls', scroll.sh > scroll.ih && scroll.ov !== 'hidden', scroll);
  const huge = await drag(1500, 1500);
  ctx.check('dragging out stops at 960×1200', huge.width === 960 && huge.height === 1200, huge);
  await drag(-500, -700);
  const s0 = size();
  const r1 = await key('ArrowRight', false);
  ctx.check('ArrowRight on the grip: 20 px wider', r1.width === s0.width + 20 && r1.height === s0.height, { s0, r1 });
  const r2 = await key('ArrowDown', true);
  ctx.check('Shift+ArrowDown: 100 px taller', r2.height === s0.height + 100 && r2.width === r1.width, { r1, r2 });
  const inn = await inner();
  ctx.check('the page follows the window size', inn.w === r2.width && inn.h === r2.height, { inn, r2 });

  // The header is sticky: the button is pressed where it is, without scrolling to it
  const pressMin = async () => {
    const b = await p().do(() => {
      const r = document.getElementById('minimizeBtn').getBoundingClientRect();
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    });
    await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: b.x, y: b.y });
    await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: b.x, y: b.y, button: 'left', buttons: 1, clickCount: 1 });
    await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: b.x, y: b.y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(400);
  };
  const minRestore = async (label) => {
    const room = await p().room;
    const rows = (await feed(host)).length;
    const expanded = size();
    await p().do(() => {
      window.scrollTo(0, 120);
      return true;
    });
    const top = await p().do(() => window.scrollY);
    await pressMin();
    const m = size();
    ctx.note(`${label} after minimize`, await p().do(() => ({ expandedScrollTop, y: window.scrollY })));
    const shown = await p().do(() => [...document.body.children].filter((el) => getComputedStyle(el).display !== 'none').map((el) => el.className || el.id || el.tagName));
    ctx.check(`${label}: minimize leaves only the header`, m.height < 100 && m.width === expanded.width && shown.length === 1 && /header/.test(shown[0]), { m, shown });
    await pressMin();
    const back = size();
    const top2 = await p().do(() => window.scrollY);
    ctx.note(`${label} after restore`, await p().do(() => ({ expandedScrollTop, y: window.scrollY, sh: document.scrollingElement.scrollHeight, ih: window.innerHeight })));
    ctx.check(`${label}: restore brings back the size and the scroll position`, back.width === expanded.width && back.height === expanded.height && top2 === top, { expanded, back, top, top2 });
    ctx.check(`${label}: room and feed intact`, (await p().room) === room && (await feed(host)).length === rows, { room, rows });
  };
  await minRestore('connected');
  await ctx.stopServer();
  await p().waitFor(() => relayUp !== true, { timeout: 15000, label: 'panel sees the relay gone' });
  await minRestore('disconnected');
  await ctx.startServer();
  await p().waitFor(() => relayUp === true, { timeout: 20000, label: 'panel back on the relay' });

  for (const lang of ['ja', 'zh', 'en']) {
    await setLang(host, lang);
    const want = { min: await say(host, 'minimize_window'), grip: await say(host, 'resize_window') };
    const got = await p().do(() => ({ min: document.getElementById('minimizeBtn').title, grip: document.getElementById('resizeHandle').getAttribute('aria-label') }));
    ctx.check(`tooltips in ${lang}`, got.min === want.min && got.grip === want.grip, { want, got });
  }
  await host.closePlugin();
  await host.openPlugin();
  ctx.check('a new plugin session opens at 380×850', JSON.stringify(size()) === JSON.stringify({ width: 380, height: 850 }), size());
}
