// 69 (0.8.0). The feed colours a failure by its code, not its words: a no-go rejection
// is vermilion and a crashing script plain red; with the rejection reworded the row is
// still vermilion. (The checklist rewords guards.ts and rebuilds; the fake host rewords
// the message on its way from the plugin to the panel, which is all the panel sees.)
import { feed, shu } from '../lib/designer.mjs';

export const meta = { title: '69 law colour keys on the code', setup: true };

const REWORDED = 'relai-smoke 69: worded some other way';

async function rows(ctx, host, label) {
  // newest first, so these are the rows this round left
  const f = await feed(host);
  const law = f.find((x) => x.cmd === 'set_text_content');
  const crash = f.find((x) => x.cmd === 'execute_code' && x.st !== 'ok');
  const vermilion = await shu(host);
  const red = await host.panel().do(() => {
    const st = [...document.querySelectorAll('#feed .feed-entry')].find((e) => e.querySelector('.cmd')?.firstChild?.textContent === 'execute_code' && e.querySelector('.st.err'))?.querySelector('.st');
    const probe = document.createElement('span');
    probe.style.color = 'var(--err)';
    document.body.appendChild(probe);
    const want = getComputedStyle(probe).color;
    probe.remove();
    return { got: st ? getComputedStyle(st).color : null, want };
  });
  ctx.note(`${label} rows`, { law, crash, vermilion, red });
  return { law, crash, vermilion, red };
}

export default async function (ctx) {
  const { fencedTextId } = ctx.need('fencedTextId');
  const once = async (label) => {
    const r = await ctx.call('set_text', { nodeId: fencedTextId, text: 'relai-smoke 69' }, { note: `${label}: write on the no-go page` });
    ctx.check(`${label}: the write is refused as guard_blocked`, r.code === 'guard_blocked', { code: r.code, text: r.text.slice(0, 200) });
    const c = await ctx.script('throw new Error("relai-smoke 69 crash");', { note: `${label}: a failing script` });
    ctx.check(`${label}: the script fails`, c.isError && c.code !== 'guard_blocked', { code: c.code });
    return r;
  };
  await once('as built');
  await ctx.look('The rejection row is vermilion, the crash row plain red.', async (host) => {
    const { law, crash, vermilion, red } = await rows(ctx, host, 'as built');
    return { ok: law?.law && law.st === 'shu' && law.color === vermilion && crash && !crash.law && crash.st === 'err' && crash.color !== vermilion && red.got === red.want, detail: { law, crash, vermilion, red } };
  });

  await ctx.pause('Reword the no-go message in packages/figma-plugin/src/guards.ts, rebuild, reload the plugin. Go.', async (host) => {
    const ui = host.runs.a.figma.ui;
    const post = ui.postMessage;
    ui.postMessage = (msg) => post(msg?.type === 'command-error' && msg.error?.code === 'guard_blocked' ? { ...msg, error: { ...msg.error, message: REWORDED } } : msg);
  });
  await once('reworded');
  await ctx.look('With the message reworded, the rejection row is still vermilion.', async (host) => {
    const { law, crash, vermilion } = await rows(ctx, host, 'reworded');
    return { ok: law?.errors.includes(REWORDED) && law.law && law.st === 'shu' && law.color === vermilion && crash?.st === 'err', detail: { law, vermilion } };
  });
}
