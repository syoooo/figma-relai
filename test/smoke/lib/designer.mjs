// What the designer does in the panel, for drivers running in the fake host. Each takes
// the host (ctx.host) and the file ('a' or 'b'), and works through the panel's own DOM:
// the same buttons, checkboxes and inputs a person uses.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * The plugin refuses designer-only panel messages while a script runs and for 3 s after
 * (a script could pose as the panel). A person is never that quick; the helpers below
 * wait the moment out unless { now: true } asks to act inside it.
 */
export function quiet(host, which = 'a') {
  return host.panel(which).waitFor(() => !scriptHold.running && Date.now() >= scriptHold.approveAt + 100, { timeout: 120000, label: 'no script running or just ended' });
}

/** Turn a page's no-go on or off in the guards window. */
export async function setGuard(host, pageName, on, which = 'a', { now = false } = {}) {
  if (!now) await quiet(host, which);
  const p = host.panel(which);
  await p.click('#guardRow');
  await p.waitFor((n) => [...document.querySelectorAll('#guardsList .guard-row')].some((r) => r.querySelector('.gname').textContent === n), { label: `guard row ${pageName}` }, pageName);
  await p.do((n, want) => {
    const row = [...document.querySelectorAll('#guardsList .guard-row')].find((r) => r.querySelector('.gname').textContent === n);
    const box = row.querySelector('input');
    if (box.checked !== want) box.click();
    return true;
  }, pageName, on);
  await sleep(200);
  await p.do(() => {
    closeGuardsModal();
    return true;
  });
}

/** 確認レベル / When to ask: open | risk | bulk | all */
export async function setDial(host, level, which = 'a', { now = false } = {}) {
  if (!now) await quiet(host, which);
  const id = { open: '#apprOpen', risk: '#apprRisk', bulk: '#apprBulk', all: '#apprAll' }[level];
  await host.panel(which).click(id);
  await sleep(150);
}

async function setSwitch(host, selector, on, which, { now = false } = {}) {
  if (!now) await quiet(host, which);
  const p = host.panel(which);
  const cur = await p.do((s) => document.querySelector(s).checked, selector);
  if (cur !== on) {
    await p.do((s) => {
      document.querySelector(s).click();
      return true;
    }, selector);
  }
  await sleep(150);
}
export const setCodeExec = (host, on, which = 'a', o) => setSwitch(host, '#allowExec', on, which, o);
export const setScopeLock = (host, on, which = 'a', o) => setSwitch(host, '#scopeLock', on, which, o);

/** The panel's switches and dial as it shows them. */
export function panelSettings(host, which = 'a') {
  return host.panel(which).do(() => ({
    level: ['open', 'risk', 'bulk', 'all'].find((l) => document.getElementById(`appr${l[0].toUpperCase()}${l.slice(1)}`).className === 'active'),
    allowExec: document.getElementById('allowExec').checked,
    scopeLock: document.getElementById('scopeLock').checked,
  }));
}

/** Wait for the approval card and return what it shows. */
export function waitForCard(host, { timeout = 30000, which = 'a' } = {}) {
  return host.panel(which).waitFor(
    () => {
      const card = document.getElementById('approvalCard');
      if (!card.classList.contains('show')) return null;
      return {
        title: card.querySelector('.approval-title').textContent,
        n: document.getElementById('approvalN').textContent,
        left: document.getElementById('approvalLeft').textContent,
        leftLow: document.getElementById('approvalLeft').classList.contains('low'),
        intent: document.getElementById('approvalIntent').textContent,
        precedent: document.getElementById('approvalPrecedent').textContent,
        cmd: document.getElementById('approvalCmd').textContent,
        hold: document.getElementById('approvalHold').textContent,
        approveDisabled: document.getElementById('approvalApprove').disabled,
      };
    },
    { timeout, label: 'approval card' }
  );
}

/** Answer the card on screen. Approve waits until the button opens (it is held while a script runs). */
export async function answerCard(host, approved, { which = 'a', timeout = 30000 } = {}) {
  const card = await waitForCard(host, { timeout, which });
  const p = host.panel(which);
  if (approved) await p.click('#approvalApprove', { timeout });
  else await p.click('#approvalCard .approval-actions .deny');
  return card;
}

/**
 * The activity feed, newest first. Each row: cmd (the command and its sub-lines), law
 * (the vermilion wall style), notice (a wall notice row), pinned, st (ok | err | shu |
 * running), color (computed colour of the command text), errors (sub-line texts).
 */
export function feed(host, which = 'a') {
  return host.panel(which).do(() =>
    [...document.querySelectorAll('#feed .feed-entry')].map((el) => ({
      cmd: el.querySelector('.cmd')?.firstChild?.textContent ?? '',
      text: el.textContent.replace(/\s+/g, ' ').trim(),
      law: el.classList.contains('law'),
      notice: el.classList.contains('notice'),
      pinned: !!el.closest('.pinned'),
      st: (el.querySelector('.st')?.className ?? '').replace('st ', ''),
      color: getComputedStyle(el.querySelector('.cmd') ?? el).color,
      errors: [...el.querySelectorAll('.err-msg, .note')].map((m) => m.textContent),
    }))
  );
}

/** The vermilion the panel uses for its walls (--shu), as a computed colour. */
export function shu(host, which = 'a') {
  return host.panel(which).do(() => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--shu)';
    document.body.appendChild(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  });
}

/** A panel string in the panel's current language (the page's own t()). */
export function say(host, key, which = 'a') {
  return host.panel(which).do((k) => t(k), key);
}

/** Press Stop in the activity header. */
export async function stop(host, which = 'a') {
  await host.panel(which).do(() => {
    stopAll();
    return true;
  });
}

/** Switch the panel language: 'en' | 'ja' | 'zh' */
export async function setLang(host, lang, which = 'a') {
  await host.panel(which).click({ en: '#langEn', ja: '#langJa', zh: '#langZh' }[lang]);
  await sleep(150);
}

/** Select nodes on the canvas (the designer clicks them in Figma). */
export async function select(host, nodeIds, which = 'a') {
  const file = host.file(which);
  file.currentPage.selection = nodeIds.map((id) => file.nodes.get(id)).filter(Boolean);
  await sleep(100);
}

/** Type a memo (precedent) in the memory window and press Enter; returns the line under the input. */
export async function addMemo(host, text, which = 'a') {
  const p = host.panel(which);
  await p.click('#memRow');
  await p.do((s) => {
    const input = document.getElementById('memInput');
    input.value = s;
    onMemInputKey({ key: 'Enter', isComposing: false, keyCode: 13 });
    return true;
  }, text);
  await sleep(600);
  return p.text('#memErr');
}

/** The file card (moment card): body, and each button with its label, row and look. */
export function momentCard(host, which = 'a') {
  return host.panel(which).do(() => {
    const card = document.getElementById('momentCard');
    if (!card.classList.contains('show')) return null;
    const buttons = [...document.querySelectorAll('#momentActions button')].map((b) => {
      const cs = getComputedStyle(b);
      const lineHeight = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3;
      return {
        label: b.textContent,
        top: b.getBoundingClientRect().top,
        left: b.getBoundingClientRect().left,
        quiet: b.classList.contains('deny'),
        disabled: b.disabled,
        color: cs.color,
        background: cs.backgroundColor,
        opacity: cs.opacity,
        wrapped: b.scrollHeight > lineHeight * 1.6 + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom),
      };
    });
    return { body: document.getElementById('momentBody').textContent, stacked: document.getElementById('momentActions').classList.contains('stacked'), buttons };
  });
}

/** Wait for a file card whose body passes test(body) (a page-side predicate source), and return it. */
export async function waitForMoment(host, which = 'a', { timeout = 15000, has } = {}) {
  const t0 = Date.now();
  for (;;) {
    const c = await momentCard(host, which);
    if (c && (!has || c.buttons.some((b) => b.label === has) || c.body.includes(has))) return c;
    if (Date.now() - t0 > timeout) throw new Error(`no file card${has ? ` with "${has}"` : ''} (last: ${JSON.stringify(c)})`);
    await sleep(150);
  }
}

/** Press the file card's button with this label. */
export async function pressMoment(host, label, which = 'a') {
  await waitForMoment(host, which, { has: label });
  await host.panel(which).do((l) => {
    [...document.querySelectorAll('#momentActions button')].find((b) => b.textContent === l).click();
    return true;
  }, label);
  await sleep(300);
}

/**
 * Every word the panel shows or says (text, placeholders, labels, titles) in what is on
 * screen: hidden elements (closed windows, cards not shown), scripts, the tool list and
 * the elements whose ids are in skip are left out.
 */
export function panelWords(host, which = 'a', { skip: skipIds = [] } = {}) {
  return host.panel(which).do((skipIds) => {
    const out = [];
    const skip = new Set(['SCRIPT', 'STYLE']);
    const walk = (n) => {
      if (n.nodeType === 3) out.push(n.textContent);
      else if (n.nodeType === 1 && !skip.has(n.tagName) && n.id !== 'toolsContent' && !skipIds.includes(n.id) && getComputedStyle(n).display !== 'none' && getComputedStyle(n).visibility !== 'hidden') {
        for (const a of ['placeholder', 'aria-label', 'title']) if (n.getAttribute(a)) out.push(n.getAttribute(a));
        for (const c of n.childNodes) walk(c);
      }
    };
    walk(document.body);
    return out.join(' ').replace(/\s+/g, ' ');
  }, skipIds);
}
