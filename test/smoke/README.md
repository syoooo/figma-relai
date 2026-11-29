# Smoke tests

The automated part of [`docs/smoke-checklist.md`](../../docs/smoke-checklist.md). One driver per checklist item, in `drivers/`, runs against either of two hosts:

- **The fake host** (`run.mjs`, also in CI): the real MCP server and its embedded relay, the built `code.js` in a Node `vm` with an in-memory `figma` global, and the built `ui.html` in headless Chrome. Steps a designer takes in the panel are done through the panel's own DOM, and what a designer would look at is judged from it.
- **Figma** (`real/daemon.mjs` + `real/run.mjs`): the same drivers against the plugin open in Figma Desktop. Steps and looks wait for the person at the keyboard.

## Run

```bash
bun run build                         # code.js, ui.html and dist/index.js are what run
node test/smoke/offline.mjs           # checks that need no plugin (start-up, tool list, argument checks, waits, Origin)
bun test/smoke/run.mjs                # the fast tier: every item without meta.slow
bun test/smoke/run.mjs --tier full    # every item, including the ones that wait out a 120 s card or a 30 s reconnect
bun test/smoke/run.mjs i082 i101      # just these
```

`run.mjs` needs Bun (it drives the panel with `Bun.WebView`, which finds Chrome or Chromium on its own; `BUN_CHROME_PATH` picks one) and Node for the server (`RELAI_SMOKE_NODE` picks one). Each item gets a fresh server on a free port, a throwaway state directory and a fresh fake file, so items do not share anything and port 9055 is never used. Results land in `test/smoke/out/<id>.json` (every call with its arguments and raw result, every check, every designer step) and `out/summary.json`; `out/<id>.log` has the server's log and the plugin's console. The exit code is 1 when an item fails or errors.

Status per item: `pass`; `pass-unjudged` (every check passed, and some look has no judge yet, so it is left for a person); `fail`; `error` (the driver threw); `manual` (it reached a designer step with no fake-host action).

### Against Figma

Close any other Relai session first (the daemon's server hosts the relay on 9055). Open the plugin in a scratch file; the room is the connection name at the bottom of the panel.

```bash
node test/smoke/real/daemon.mjs --file "<exact file name>" --room <room>   # keep it running
node test/smoke/real/run.mjs setup i082 i084 i096   # queue items; exits 10 when a step needs you
node test/smoke/real/run.mjs go                     # after doing what a PAUSE asked
node test/smoke/real/run.mjs go ok|ng [note]        # after a LOOK
node test/smoke/real/run.mjs teardown               # undo what setup made
node test/smoke/real/run.mjs stop
```

Item 91 and 107 need a second file: add `--file-b "<name>" --room-b <room>`. The daemon keeps its queue, results and fixtures in `test/smoke/real/work/` (`--work` moves it), and uses a temporary state directory unless `--state` names one.

### Against Figma, nobody at the panel

```bash
bun test/smoke/real/unattended.mjs --file "<exact file name>" --room <room> [--file-b "<name>"] [--branch "<name>"]
bun test/smoke/real/unattended.mjs --dry-run        # the same run against the fake host
```

This runs the items only Figma can answer (the drivers with `fake: false`), then every driver whose source has no designer step, in one server session, and writes `test/smoke/real/work/unattended-<time>/` (`<id>.json`, `summary.txt`, `summary.json`, `server.log`). Before the first item it checks that the plugin is on the relay, that it is the named file, and that a script runs without an approval card. A step only a person can take (closing the plugin, opening another file, quitting Figma, hiding its window) is `promptUntil(ctx, { act, message, until })` from `lib/figma.mjs`: the runner rings and shows the message, and the driver polls `until` and goes on by itself; under the daemon it is an ordinary pause. In a dry run the runner does `act` on the fake host instead, and checks that need an API the fake host lacks do not count against the Figma-only items. The checklist's [How the items are run](../../docs/smoke-checklist.md#how-the-items-are-run) has the one-time setup of the scratch file.

### Comparing two runs

```bash
node test/smoke/compare.mjs <out dir A> <out dir B>
```

pairs each item's calls by their note and lists where the results differ in shape (outcome, error code, number of text blocks, JSON keys and value types). Run it on a Figma run and a fake-host run of the same release to see where the fake host has drifted from Figma.

## Layout

```
test/smoke/
  run.mjs           fake-host runner (one fresh world per item)
  offline.mjs       checks without a plugin
  compare.mjs       shape diff of two runs
  drivers/          one file per item: i080.mjs … i110.mjs, setup.mjs, teardown.mjs, plumbing.mjs
  lib/ctx.mjs       what a driver gets: call, script, batch, check, note, pause, arm, look, fixtures
  lib/mcp.mjs       starts dist/index.js over stdio (restartable), keeps its log
  lib/designer.mjs  designer steps in the panel: no-go pages, the dial, switches, cards, the feed, memos, file cards
  lib/kit.mjs       the two-file kit setup items 91 and 107 share
  host/fake-figma.mjs  the in-memory figma global (nodes, pages, variables, plugin data, clientStorage, events)
  host/plugin.mjs   one plugin run: code.js in a vm, ui.html in Chrome, the postMessage bridge between them
  host/index.mjs    the files, the machine they share, opening and closing the plugin, panel helpers
  real/daemon.mjs, real/run.mjs   the same drivers against Figma
  real/unattended.mjs  Figma-only items and drivers that need nobody, in one go
  lib/figma.mjs     what those items use: the rooms listed, a step a person takes, the window, PNGs
```

## Adding an item

1. Write `drivers/iNNN.mjs` with `export const meta = { title }` and `export default async function (ctx) { … }`. Calls go through `ctx.call(tool, args, { note })`; a note names the call in the results and pairs it in `compare.mjs`.
2. Meta: `setup: true` runs `drivers/setup.mjs` first (a no-go page with a text node, one text node on the current page, the dial at RISK, code on); `files: ['a', 'b']` opens the plugin on a second file (`ctx.target.fileB`, `{ target: 'b' }` on a call); `slow: true` keeps it out of the fast tier; `gate: false` skips the opening file check; `fake: false` keeps it out of the fake-host run.
3. A designer step is `ctx.pause(message, prep, react)`: in Figma the message is shown and the person answers go; in the fake host `prep(host)` is awaited and `react(host)` then runs alongside the driver (to answer the card the next call brings, or close the plugin mid-call). `ctx.arm(message, react)` is a pause with only the reaction.
4. A look is `ctx.look(question, judge)`: in Figma the person answers ok or ng; in the fake host `judge(host)` returns `true`/`false` or `{ ok, detail }`, read from the panel (`lib/designer.mjs`) or the fake file (`host.file('a')`, `host.notifications()`). A look without a judge is recorded as left for a person.
5. If the plugin calls a Plugin API member the fake does not have yet, the run shows a `TypeError` in `out/<id>.log`; add the member to `host/fake-figma.mjs`, following what Figma returns, not what we expect it to. Then run the item against Figma once and compare the two runs.

## What the fake host cannot tell you

It is written from what we know Figma does, so where that knowledge is wrong the fake host passes anyway. Still checked only in Figma: rendering and `exportAsync` output; fonts that fail to load; component sets, variants and libraries; branches, merges, `root.name` on a branch and `fileKey`; `clientStorage` quirks across plugin runs; the iframe's real `"null"` Origin, Figma's window size limits and timer throttling in a hidden window; how timers die when the plugin closes (here they are all cleared); and anything a new Figma release changes. Its panel runs in Chrome with local network access checks off, as Figma lets a plugin iframe dial localhost.
