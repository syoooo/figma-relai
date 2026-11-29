// 47. A law rejection does not look like a crash: the no-go row is vermilion with a hairline
// at its left edge and a faint wash, the crash is plain error red, the NO-GO count is
// vermilion while a fence stands, and the time column does not move between the two.
import { feed, shu } from '../lib/designer.mjs';

export const meta = { title: '47 law rejection vs crash in the feed', setup: true, needs: ['setup', 'designer: look at two feed rows'] };

export default async function (ctx) {
  const fx = ctx.need('fencedTextId');
  const law = await ctx.call('set_properties', { nodeIds: [fx.fencedTextId], properties: { opacity: 0.5 } }, { note: 'no-go rejection' });
  ctx.check('the no-go write is refused with guard_blocked', law.code === 'guard_blocked', { code: law.code });
  const crash = await ctx.script('throw new Error("relai-smoke 47 crash");', { note: 'a script that fails' });
  ctx.check('the failing script errors (not a wall code)', crash.isError && !['guard_blocked', 'scope_locked', 'designer_only'].includes(crash.code), { code: crash.code });
  await ctx.look('The no-go row is vermilion with a left hairline and a faint wash; the crash row is plain red; both time stamps line up.', async (host) => {
    const p = host.panel();
    await p.waitFor(() => !document.querySelector('#feed .feed-entry .st.running'), { label: 'rows settled' });
    const s = await p.do(() => {
      const rows = [...document.querySelectorAll('#feed .feed-entry:not(.notice)')];
      const pick = (el) => {
        const cs = getComputedStyle(el);
        return { cls: el.className, cmd: el.querySelector('.cmd').firstChild?.textContent, st: getComputedStyle(el.querySelector('.st')).color, cmdColor: getComputedStyle(el.querySelector('.cmd')).color, bg: cs.backgroundColor, shadow: cs.boxShadow, tLeft: el.querySelector('.t').getBoundingClientRect().left, tRight: el.querySelector('.t').getBoundingClientRect().right, cmdLeft: el.querySelector('.cmd').getBoundingClientRect().left };
      };
      const probe = (v) => {
        const e = document.createElement('span');
        e.style.color = `var(${v})`;
        document.body.appendChild(e);
        const c = getComputedStyle(e).color;
        e.remove();
        return c;
      };
      return { law: rows.find((r) => r.classList.contains('law')) && pick(rows.find((r) => r.classList.contains('law'))), crash: rows.find((r) => r.querySelector('.st.err') && /execute/.test(r.textContent)) && pick(rows.find((r) => r.querySelector('.st.err') && /execute/.test(r.textContent))), err: probe('--err') };
    });
    const vermilion = await shu(host);
    const ok =
      !!s.law && !!s.crash &&
      s.law.st === vermilion && s.law.cmdColor === vermilion && /inset/.test(s.law.shadow) && s.law.bg !== 'rgba(0, 0, 0, 0)' &&
      s.crash.st === s.err && s.crash.st !== vermilion && !/law/.test(s.crash.cls) && s.crash.bg === 'rgba(0, 0, 0, 0)' &&
      s.law.tLeft === s.crash.tLeft && s.law.tRight === s.crash.tRight && s.law.cmdLeft === s.crash.cmdLeft;
    return { ok, detail: { ...s, vermilion } };
  });
  await ctx.look('The NO-GO count in the file card is vermilion while the fence stands.', async (host) => {
    const s = await host.panel().do(() => ({ n: document.getElementById('guardsCount').textContent, cls: document.getElementById('guardsCount').className, color: getComputedStyle(document.getElementById('guardsCount')).color }));
    return { ok: Number(s.n) >= 1 && s.color === (await shu(host)), detail: s };
  });
  ctx.note('feed', (await (ctx.mode === 'fake' ? feed(ctx.host) : Promise.resolve([]))).slice(0, 4));
}
