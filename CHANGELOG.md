# Changelog

## 0.8.3

One panel per file, scores that leave out what they could not measure, and a server that brings everything it runs.

### Breaking changes

- **A file's commands go to one panel.** With the plugin open twice on the same file, the relay sent every command to both, so each write ran twice. A room now keeps one plugin: the panel opened last, or connected by hand last, takes it over, and the other leaves the room, says another panel is connected, and stops redialing until Connect is pressed. After a relay restart the room stays with that panel, whatever order the panels dial back in. A 0.8.2 or older panel that joins takes over as before.
- **Health and readiness scores are version 3.** A health category, or the readiness score's tokenized paint, with nothing in scope or fewer than 5 things to measure is listed under `notScored` with the reason and left out of the score instead of getting full marks; with nothing scored, health has no score and no grade. Readiness now gives 10 of its 100 points to the share of variables with a WEB code syntax (semantic names drop from 25 to 15). Both scores carry `scoringVersion`; compare two runs only when it matches.
- **Token borrowing is judged by collection.** `analyze_design aspect:token_debt` and the `token_borrowing` rule counted an alias into another collection as a borrow when its group was used by fewer than three groups, so semantic tokens pointing at their own primitives were reported. An alias into a collection that never aliases back is now a layer, counted in `layerAliases` and not listed; within a collection, and between two collections that alias each other, borrows are judged as before.

### Changes

- **Deleted variables are not treated as live.** Figma still returns a deleted variable by id. The commands that update, bind or alias a variable, and precedent token refs, now check the id against the file's local variables (a library variable stays allowed) and say it was deleted.
- **Missing WEB code syntax is reported.** Besides the readiness points, `validate_design_rules` adds `token_code_syntax` for bound tokens that have none, and points to `manage_variables action:set_code_syntax`.
- **A precedent says when its node has changed since it was recorded.** Recording a precedent keeps a short hash of each referenced node's key properties (position aside); a write to a node that no longer matches surfaces the precedent with `nodeChangedSinceRecorded`.
- **A script that threw says whether the file changed.** `execute_figma` reported every script error as `unknown`, read the canvas first. When nothing in the script could write and its run left no trace, the error is now `not_applied` with `fix_input` and says the file did not change. The check reads the source and leans to "may write"; anything else stays `unknown`. The tool's description also names the async APIs dynamic-page mode needs (`getNodeByIdAsync`, `getMainComponentAsync`, the `set*StyleIdAsync` setters, `page.loadAsync`).
- **tokenize matches in the modes a node is in.** `manage_variables action:tokenize` compared hardcoded colors and numbers with each variable's value in its collection's first mode, aliases too. In a frame set to another mode it missed the variable the frame shows and could pick one that looks different there, so `fix:true` could change the node's color. Values are now read in the node's modes: those set on the node or its ancestors, and each collection's default for the rest.
- **Precedent writes sent together all stay.** Two `update_precedent` or `record_precedent` calls with refs, sent at the same time, kept only one change, and an update could bring back a precedent removed meanwhile. The file's precedents are now read after the refs are resolved.
- **A script that changed the canvas asks for a look.** An `execute_figma` result whose script made or changed nodes carries `look`, one sentence asking for a screenshot of them before finishing. It is given once, and again only after a screenshot or an export.
- **Reading a no-go page is not a breach.** A script with nothing in it that could write may return the id of a node it found on a no-go page; that is no longer reported as `script_breach`.
- **A batch the walls refused shows as refused in the feed.** Its row was ticked when every item had been turned away; it now settles vermilion with the refusal's message.
- **Designer events survive a composed read.** A tool that builds its result from several plugin commands, such as `get_document_overview`, dropped the designer events they carried, and `get_events` no longer had them. They now come in a text block of their own.
- **Smaller fixes to what results say.** A refused precedent (a token ref that names no variable, empty text, an unknown kind, an id with no precedent) is `not_applied` with `invalid_params` instead of `unknown`. `validate_design_rules` lists `token_coverage` under `notChecked` for a node with no paints instead of passing 0 of 0. `token_debt` returns `instancesSkipped` and says it when the property scan skipped instances of a broken component set. FILL on a shape whose parent has no auto-layout names the parent and its layoutMode.
- **The Japanese and Chinese panels say MCP server, not relay.** Japanese readers say Relai as リレー, so the panels now speak of the MCP server (サーバー and 服务器 on the connection chip). The Japanese push refusal names the kit and the file that moved it, and the setup guide names all three ports, 9055 to 9057. The English refusal says "chars now".
- **Skills.** Precedent examples carry their reason instead of a bare "never", `record_precedent` asks for it, and sample phrases are in English or the designer's language. The QA gate says not scored is not a pass. The comment skill and `manage_comments` say a comment asks only for design changes on the canvas: conventions, precedents, rulesets and no-go page settings are left to the designer.
- **The server bundles what it runs.** `npx figma-relai` no longer resolves the SDK, ws, zod or their dependencies on your machine at start; the nine bundled packages are listed with their licences in `dist/THIRD_PARTY_LICENSES.txt`. Request ids use Node's `crypto.randomUUID`. The install commands in the README, the panel's setup guide and the site pin the version; an upgrade is choosing the next version.

## 0.8.2

A plugin that goes quiet or steps away is kept and waited for, and the panel speaks the designer's language.

### Changes

- **`batch_execute` tells the agent when it met the walls.** What the walls did during a batch (a no-go zone or setting put back, a refused panel action, a lost panel) now comes after the batch's results as its own text block, `law` plus the LAW RESTORED warning, the same as a single command reports it, and in the call's `_meta` receipt. What a script inside the batch put back, which its own item already reported, is in that block and receipt too, nested batches included. The results themselves are unchanged; an older plugin or server sends nothing new.
- **Deny on an approval card counts the first time.** Right after a script, Deny now applies at once instead of being bounced back. Approve still waits out the script and the 3 seconds after it: the button is held and the card says how long, on its own line under the buttons so Approve and Deny stay on one line in a narrow panel, then it opens by itself.
- **A panel action that fails says why in the panel's language.** A precedent that is too long, a full file memory, a kit that is missing or full, a file with no rules or too many, and an import that is empty or has no kit name now read in Japanese or Chinese when the panel is set to them. The error text an agent gets for the same failure is unchanged.
- **An idle plugin stays connected.** The relay closed any connection that had sent no message for two minutes, even while it was answering the relay's pings, so a plugin sitting idle, or in a hidden window whose timers the browser slows down, was dropped every few minutes and had to dial back. An answered ping now counts as activity; a socket that leaves a ping unanswered is still closed when the next one is due, within a minute of its last answer.
- **A call waits up to 30 seconds for a plugin that is between reconnects.** When the plugin has left its room and no other plugin is live to follow, a call now waits for it to come back instead of failing with `plugin_absent` after 2.5 seconds. A room chosen with `join_room` is always waited for this way, even when a plugin is live elsewhere. Nothing is sent while it waits. A plugin that moved to another room is still followed after 2.5 seconds; a plugin that is really closed is reported about 30 seconds later than before.
- **A call that passes `room` waits up to 10 seconds for its plugin.** It used to fail with `plugin_absent` at once when the room had no plugin. Now, when the relay still has the room (this session or another one is in it), the call waits up to 10 seconds for the plugin to come back, asking the relay every 2.5 seconds, and sends nothing while it waits. A room the relay does not have, such as a mistyped name, still fails at once and is no longer joined.
- **`create_node` colors rectangles, ellipses, polygons and stars.** `fillColor` and `strokeColor` were dropped for these four shapes, so they came out in Figma's default grey while the result said `applied`. They are now applied, as they already were for frames and sections; a shape created without them keeps the default fill.
- **The panel's refused-push card stacks its three buttons.** Export to compare, Overwrite anyway and Not now stand one to a row, the first on top, instead of wrapping their last word onto a second line. Not now and the other ways out of a file card, Deny on an approval card and Dismiss on a proposal are a plain secondary button rather than the grey of a disabled one, and stay readable when hovered. A file card whose rules differ from its kit stacks its three choices the same way.
- **The Japanese panel speaks everyday UI language.** Kits, rooms, precedents, conventions and no-go pages are called ルールセット, 接続名, メモ, ルール and 保護ページ, one name for each across the panel, instead of キット, ルーム, 判例, 規約 and 立入禁止; the Chinese panel uses the same names. Headings, accessible names, the approval card's scale line, the connection chips, the groups of the tool list and the Figma notice after promoting a memo or accepting a no-go page now follow the panel's language too. The approval levels OPEN, RISK, BULK and ALL stay as they are, and the English text is unchanged.
- **The agent calls a kit by the panel's name.** `manage_rulesets` told the agent to say kit, not ruleset, when speaking to the designer, even in Japanese or Chinese, where the panel says ルールセット and 规则集, and it pointed to a KIT row the panel no longer has. It now gives the panel's name in each language and where the KITS window opens, as the memory skill does.
- **A refused kit or memory command reports `not_applied`.** A push over a kit that moved, a restore over newer file law, a missing kit, an unlinked file, a full file memory and the other refusals the panel words are thrown before anything is written, but the result said `unknown` and asked the agent to read the file first. They now say `not_applied`; the code stays `handler_error`. A restore refused after `link_ruleset` wrote the link, and a kit store that did not keep a write, still say `unknown`.

## 0.8.1

The walls hold against the agent in the same session, and the panel no longer goes quiet.

### Breaking changes

- **An agent can no longer lift the designer's no-go zones.** `manage_pages action:unguard`, and `set_guards` anywhere — inside `batch_execute` too — are refused with `designer_only` when they would lift a zone the designer set; the message starts with `Designer-only:` and points to the panel. An agent can still add zones, and lift one it added itself in the same plugin session. `unguard` now sends a removal request, so a 0.8.0 or older plugin refuses it ("set_guards needs pages") rather than lifting anything.
- **`batch_execute` asks by what it wraps.** At RISK a wrapped ghost-making or irreversible command asks; at BULK a single wrapped `execute_figma` asks; at ALL a batch of reads no longer asks. Batches nested deeper than three levels are refused with `invalid_params`. At ALL every `execute_figma` still asks, even one that only reads, because the plugin cannot tell before it runs.

### Changes

- **Wall settings are the plugin's own and stored per file.** The confirmation level, the code toggle and the scope lock are enforced from the plugin's copy and saved per file; a lock no longer follows you into another file. A script that rewrites them, or clears a no-go zone, is undone when it ends — or at the next command, for a delayed write — and reported as `law` with a LAW RESTORED warning. The code toggle is read from that copy too, so a script writing plugin storage cannot turn it on.
- **The panel's handler is out of a script's reach.** Panel messages are registered with `figma.ui.on`, so a script cannot call them as the designer, and designer-only panel actions are not applied while a script runs or for 3 seconds after; the feed says so and the control goes back.
- **`execute_figma` reports what a script reached across a wall**, as `violations` and a `script_breach` notice: nodes on a no-go page or outside the scope lock, among those it created through the `relai` helpers or returned. A script that throws is checked for the nodes it created before the throw. Changes a script makes to conventions, precedents or the kit link are reported, not reverted.
- **A multi-node `set_text` is checked item by item** against no-go zones and the scope lock before it runs; 10 or more items ask at BULK.
- **Precedents arrive before the write**: matched against the file as it was, first in the result, on each item of a batch, and on the approval card (the first two).
- **The approval card counts down** and turns amber in its last 30 seconds; a timed-out card says so on its row.
- **Kit results stay where you acted.** Push and restore results, refusals included, stay on the card or in the kit list, with who moved the kit and when; overwriting someone else's push takes a second click. A ruleset restored on open leaves a card instead of a toast.
- **Wall notices stay in the activity feed until dismissed**: no-go pages put back, settings restored, a script that reached across a wall, a refused panel action, a panel that lost its relay link during a command.
- **Command errors no longer show a toast**; the activity feed records them, and a failed precedent note says why under its input.
- **Every call that reached the plugin ends with a `[relai]` line**, reads included, and a failed command's line names the file.
- **A call in flight fails at once when its plugin closes**, as `link_dropped` with outcome `unknown`, instead of waiting for its timeout.
- **Results are cut at 40,000 characters**, so the cut text, its notice and the `[relai]` line stay under the 50,000-character limit at which some clients move a result out to a file. A 0.8.0 server still cuts at 50,000.
- **The write log says why a command did not run**: denied, timeout or stopped.
- **The resize corner no longer draws a dark square**, and the code-execution switch says that scripts can reach no-go pages and are reported, not blocked.
- **README, SECURITY.md, the site and the tool descriptions say what the walls do now**, including where they stop: scripts are checked after they run, and nothing guards writes that do not go through Relai.

## 0.8.0

Every result says whether Figma changed.

### Breaking changes

- **Results carry an outcome block and metadata.** A write, a failure, an uncertain result or a call that names its target gets a second text block after the body, starting with `[relai]`: `applied`, `not_applied` or `unknown`, the error code, the request id, the file and the room. The first text block is unchanged. The same receipt sits in machine-readable form under `_meta["io.github.syoooo.figma-relai/call"]` (`outcome`, `partial`, `error: { code, retry }`, one entry per plugin command in `calls`, `target`, `truncated`). A client that joins every text block now sees the extra line.
- **Failures set `isError`.** Relai's own errors used to come back as ordinary text starting with `Error:`; clients now see them as failed tool calls, and scripts that read only `isError` will start seeing failures they used to miss. The text still starts with `Error:`.
- **`join_room` errors read `Error: …`** instead of `Error joining room: …`, and carry `isError` and a code like every other tool.
- **Stop no longer answers for the plugin.** The panel used to send "Cancelled by designer" the moment Stop was pressed, while the command kept running in Figma. Now Stop asks the plugin to cancel and tells the server it was pressed; the agent gets the command's real result or error, or `cancel_unconfirmed` (outcome `unknown`) when nothing follows within 10 seconds. Scripts that matched "Cancelled by designer" will no longer see it from a current panel.
- **The relay refuses web pages.** A WebSocket handshake that carries a browser Origin other than `"null"` (the plugin panel's sandboxed iframe) gets a 403 from both the embedded and the standalone relay. Clients that send no Origin — the MCP server, `doctor`, scripts — are unaffected.
- **After the session follows the plugin to a different file, the first call is refused** with `room_changed` and nothing is sent. Sending the call again goes through, as does a call whose `expect_file` names the new file. The refused call has already moved the session's default room to the new file — that is what lets the resend go through — so `join_room` back to the old room if the move is not what you want. Following the plugin to the same file stays silent.

### Changes

- **Every tool reports an outcome.** Registration goes through one wrapper, so no tool can forget to: `applied` means the plugin confirmed the command ran, `not_applied` means certainly nothing changed, and `unknown` means it may have — a timeout, a dropped link, an unconfirmed Stop, a script that threw part-way. A multi-command tool reports the combined outcome, with `partial` when some of it was written; `batch_execute` and a multi-node `set_text` report each item, with skipped items as `cancelled`.
- **Errors carry a code and what to do next.** One table of codes is shared by the server and the plugin — `timeout`, `link_dropped`, `relay_unresponsive`, `plugin_absent`, `room_ambiguous`, `room_changed`, `wrong_file`, `guard_blocked`, `scope_locked`, `denied_by_designer`, `approval_timeout`, `cancelled`, `script_error` and more — each with a default outcome and a retry class (`retryable`, `read_canvas_first`, `fix_input`, `needs_human`). Errors from older plugins are classified by their wording, and anything unrecognised counts as possibly applied.
- **A call can name its file.** Every tool except `join_room` and `get_events` takes optional `room` (send this one call to that plugin room, leaving the session's default room alone) and `expect_file` (refuse unless the target file's name is exactly this). The server checks `expect_file` before sending, and a current plugin checks it again against the live file name before running anything; a mismatch is `wrong_file` and names the room where that file is open, if any.
- **`join_room` says what it found**: the file in that room, whether a plugin is there at all, and the main file's name when the room is a branch and the server already knows it.
- **A dropped link is reported per call**, with its close code and, when another process hosted the relay, a note that this one takes over in about two seconds. A room listing or a join that gets no answer is `relay_unresponsive` — nothing was sent to Figma — rather than a timeout that may have applied.
- **Long results are kept whole on this machine.** Text over 50,000 characters is cut before it reaches the model, and the full text is written to `~/.figma-relai/results/` (mode 0600, the newest 50 files, none older than a day); the cut notice names the file. A current plugin hands `execute_figma` results of up to 4,000,000 characters to the server for this; an older plugin still cuts at 50,000 itself, and that cut text is never passed off as the full result.
- **The panel tells law from crash by error code, not by wording**, and a command's row settles when its result arrives even while the relay link is down — with a note that the result did not reach the AI. After Stop the row reads "Stop requested" until the plugin's real answer settles it.
- **Plugin errors say which phase they came from.** A refusal before the handler ran (unknown command, wrong file, approval denied, timed out or stopped) is `not_applied`; an error while it ran is `unknown` for writes. A fixing token-drift scan stopped part-way reports what it already wrote.
- **`execute_figma` puts `figma.skipInvisibleInstanceChildren` back** after each script, so a script that turns it on for speed no longer hides instance sublayers from every later command.
- **The session log records outcomes.** `get_events scope:"agent"` lists each command's request id, room, outcome and error code.
- **The server instructions explain how to read a result** and when to pass `room` or `expect_file`.
- **The standalone relay typechecks on its own**, and the root `typecheck` covers it.
- **One new pitfall — 79 in the ledger:** `figma.skipInvisibleInstanceChildren` is plugin-wide, not per script.

## 0.7.11

Limits that held on one path now hold on all of them.

- **A rewrite can no longer push the file memory past its cap.** `update_precedent` was never measured against the 64KB budget, so a memory could creep over it one edit at a time — and then refuse every new `record_precedent`. Rewrites are held to the same cap now; one that shrinks the memory always passes, which is how a memory already over gets back under. The refusal says the size after the write, the size now, the limit, and by how much.
- **A kit restore seeds every precedent or none.** When the file memory can't hold all of a kit's seed precedents, none are written — the law itself is still restored, since that is what a merge wound takes — and the result carries `precedentsSkipped` with the count, the limit and the next step. The panel's restore, link-and-restore and the automatic merge heal all say so, in the same words.
- **A precedent's token ref has to name a variable.** Writes carry `VariableID:N:M`, so a ref saved as a bare `N:M` could never match one; it gets the prefix now. A ref that names no variable is refused with nothing saved, instead of being kept where it can never surface. An approval's typed reason survives a variable that can't be found — it is kept, without the ref.
- **`diff_nodes` is read-only for real.** Its checkpoints were written as plugin data onto the very node being watched, by a tool marked read-only. They live in the server's memory now (the latest 200); a server restart clears them, and old `relai.checkpoint` entries in files are ignored.
- **`annotate` can write.** `set` and `set_multiple` sent the label as an object; Figma takes a string, so every write failed with `Expected string, received object`. Labels go out as `labelMarkdown` now, unset fields are left off, and existing annotations are kept. A node type that takes no annotations is an error naming the type, instead of a silent success.
- **Tool advice stops pointing at tools that don't exist.** Results and descriptions recommended nine tool names the server does not expose — `bind_tokens`, `update_node`, `set_auto_layout` and others from before the tool surface was consolidated — in 31 places. They point at `set_properties`, `manage_variables` (`tokenize`), `manage_components`, `navigate`, `get_node_data` and `analyze_design` now, and a test fails the build if a recommendation names a tool that isn't there.
- **The token-debt audit says how many borrows it cut.** Its summary counted the 40 borrows it listed as if they were all of them, and the total never reached the result. The summary carries the real count with "(showing 40)" when the list is partial, and the data carries `borrowCount` and `borrowsTruncated`.
- **`join_room` says which file it joined.** The reply names the file in that room — or says no plugin is there yet — and that every agent in one MCP server process shares a single room, so a join from any of them moves them all.
- **`execute_figma` summarizes only real nodes.** A plain object a script returned with `id`, `type` and a `parent` key was taken for a node and lost every other field. Only Figma's own node objects are summarized now; styles are not mistaken for nodes either, and come back with their fields.
- **The plugin window can be minimized and resized.** Minimize folds the panel down to its header and brings back the size and scroll position it had, without reloading the panel or dropping the relay. A grip in the bottom-right corner resizes it by pointer or arrow keys, between 320×320 and 960×1200; the size holds for the plugin session. Stop stays reachable in the folded header, and an approval request or a no-go proposal opens the panel again.
- **Switching the language is saved.** The EN/日/中 buttons changed the labels and then failed before saving, so the next launch came back in the old language. The choice is kept now.
- **Sixteen new pitfalls, six sharpened, one retired — 78 in the ledger.** Among the new ones: writing `textAutoResize` resets truncation; removing an instance with slots leaves undeletable orphans; `getNodeByIdAsync` throws on a variable's bare id; range reads throw on an empty text; `exportAsync` crops to clipping ancestors; a bound paint's `color` is only a fallback that can stay on screen; and renaming a variant axis unbinds instances and can reset their plain overrides. The entry that documented the old `execute_figma` node check is gone with the bug.
- **README and SECURITY.md say what the checks actually cover.** Earlier wording claimed that only the designer edits the no-go list, that agents can't move the confirmation dial, and that room names are secrets. An agent can add or lift a no-go zone through `manage_pages`; a script can rewrite Relai's settings while code execution is on; the relay lists rooms to anyone who asks; and scripts, list-shaped commands and operations inside `batch_execute` are checked less than a single command. A new "How far the law reaches" section says what each path a write can take is held to.

## 0.7.10

The audit learns what an icon is; the ledger learns three ways a component set lies.

- **Fixed-text audits stop crying wolf about icon glyphs.** `audit_dimension_stability` flagged every icon-font ligature as a clip risk — a fixed square box around a resolved ligature is the design, not a bug, and in one measured design system 87% of 106 warnings were exactly that. Texts set in known icon fonts (Phosphor, Font Awesome, Material, and friends) are now counted separately as `iconGlyphsExcluded`; `fixedText`/`fixedTextCount` carry only the boxes that can actually clip.
- **Three new pitfalls** in the ledger every session reads: freshly created frames count their strokes into hug sizing (`strokesIncludedInLayout` defaults true — a hairline divider makes a 40px row report 40.5); converting a frame to a Slot in the UI freezes its sizing at FIXED and strips the `characters` references of the text inside it; and `combineAsVariants` re-keys every component property and can drop a TEXT property's reference on the way — survival is luck, audit the wiring after every combine.

## 0.7.9

- **Every file gets its own room.** The plugin saved one room name for the whole machine, so opening the panel in a second file made both instances claim the same address — whichever answered at a given moment won, an agent's probes landed in whichever file happened to hold the name, and a law-restore script came within one `--dry` of writing design-system conventions into a user-side file. Rooms are now stored per file: a private seed the file carries, split by branch name so a branch and its main stop colliding too. First open after this release mints each file a fresh room once; auto-pairing follows it.
- **A push can no longer flatten a kit it never read.** The ruleset link travels with file copies and branches, so a stray copy could aim `push` at a kit it had no business rewriting and replace it wholesale — measured once: 7,456 chars of law overwritten by another file's 2,838, author unknown. Push now carries force-with-lease semantics: if the kit has moved since this file last synced it, the push is refused with the kit's size, its date, and — new — the name of the file whose panel last wrote it (`updatedBy` is stamped on every save and push, so the next overwrite has a signature instead of a mystery). `force:true` remains for the deliberate case.
- **One broken component set no longer kills a whole-file audit.** `componentProperties` throws when an instance's backing set carries variant errors — and that set may be a soft-deleted draft sitting on no page at all, reachable only through one forgotten 12×12 instance. The property-binding scans now guard each read, count the skips, and keep walking.
- **The relay notices dead sockets — and never kills a busy one.** There was no keepalive at all: half-open connections lingered until a write failed mid-flight. The relay now pings on a generous cadence; browsers answer pings in the network stack, so a plugin pinned by a three-minute `findAll` stays connected, while a socket whose tab is actually gone gets reaped. Close events log their code, so the next mystery drop leaves a paper trail.
- **A fully tokenized component set stopped being accused of 0% token coverage.** The set's own dashed container carries a corner radius, which the coverage metric counted as one unbound styleable property — the only one it could see — and averaged into an accusation. Containers report no metric now instead of a wrong one.
- **Three new pitfalls** in the ledger every session reads: `setBoundVariable` takes the variable object, never the id string; rebinding width/height on a node inside an instance is a silent no-op — only unbind persists, and when the main is already clean, unbind *is* the repair; and the broken-set crash above, with the cheap way to find the culprit.
- **The checkup nudge speaks the panel's own Japanese.** 「前回の総点検から{d}日。AIに一声どうぞ」 — the old line asked you to talk to an エージェント; the panel says AI everywhere else.

## 0.7.8

- **The law's no and the machine's no stopped sharing a color.** A write bounced by a no-go zone or the scope lock rendered in the same red as a crashed script — the file speaking and the machine failing, indistinguishable at a glance. Law rejections wear vermilion now: the row takes a hairline rule at its left edge and a faint wash, the command name goes vermilion, and the timestamp column does not move a pixel. The NO-GO count in the file card turns vermilion while a fence is standing. Around all of it, the panel's separator lines drop to half-pixel hairlines — the same ladder the site uses — while card outlines keep their weight.
- **A scoped search actually searches the scope.** `search_nodes` with a `parentId` silently ran against the current page instead: the handler read the scope under a different name than the server sent it (a copy-paste from `get_node_tree`), and the miss was invisible because the results still looked plausible — plausible enough to misidentify the contents of a guarded page during a demo shoot, which is how it was caught. The scope arrives under both names now, so sideloaded plugins one release behind keep working against the always-current server.
- **The README argues the case the site makes.** Rewritten front to back — the file's veto leads, the law section moved above the capability catalog, and the honest answers (no magic undo, where the law lives, how far enforcement reaches) are in the document instead of waiting in an FAQ. English only now, and it reaches the npm page with this release.

## 0.7.7

- **The no-go zones stopped accusing you of reading.** A script that only looked at the file — listing page backgrounds, reading the guards value — was reported as having written to a guarded page, because the check took every `1234:5678` in the returned JSON as something the script had touched. Two separate ways of being wrong: a returned *page* id resolved to "the page itself", so merely naming a no-go zone in a result looked like editing it; and the pattern also sliced the main component's id out of the middle of an instance sublayer's, so fixing an override on one page was reported against the component's page somewhere else. Ids are read whole now, and only scene nodes count — a page id in a result is data, not a confession. Six false alarms in one afternoon is how a real warning gets trained into wallpaper.
- **Restore will not walk backwards over newer law.** The file's conventions carried no timestamp, so "these differ from the kit" was the most the panel could say — and the only button it had ran kit → file. On one afternoon that replaced a law written minutes earlier with a month-old ancestor, silently, because nothing in the product was comparing the two dates. The file's law is stamped when written; drift now names the side that was written last, the card leads with **Send mine to the kit** when that side is the file, and a restore that would destroy newer writing is refused with both sizes and both dates until you say `force`. Healing a merge wound is unchanged — an empty file has nothing to lose.
- **A kit that refuses a write says so.** The ruleset store reported a save, then came back at its previous size after the plugin restarted; a kit that looks like a backup while quietly holding a stale copy is worse than no kit at all, because it is trusted and then restored from. Every write is read back and compared, and a store that did not keep it now fails loudly instead of leaving you to find out at the next merge.
- **The plugin can move rooms without going missing.** Reopening it, or switching a file to one of its branches, hands it a fresh room name — and pairing was chosen once and never revisited, so every command answered "the Figma plugin is not open" about a plugin sitting right there, while `join_room` cheerfully listed the live one. A room that goes quiet is now checked against the relay: exactly one plugin elsewhere and the session follows it, several and they are named so you can choose.

## 0.7.6

- **The stop control stopped shoving the header around, and stopped appearing for work nobody wants to stop.** It was a bordered box that flicked in and out with `display`, inside a group pinned to the right edge — so every command start pushed the history link 62.6 pixels sideways and every settle pushed it back, for a 0.1-second read as readily as for anything worth interrupting. It is a word now, set into the leader rule between the section name and the elastic dashes, which pay for its width out of their own: across idle, armed, armed-with-a-count and hovered, the history link does not move by a thousandth of a pixel and the row keeps the same height as the rule below it. It opens and closes on the transition the activity rows already use, because things in this panel open and close rather than appear. And it is bound to a busy *streak* rather than to "is something running": twenty serial short commands are one streak that opens the slot once, where the old button blinked twenty times. Nothing under two seconds raises it at all.
- **It says how much it will take.** `stopAll` has always been global, and a single word for a global abort is concealment by omission — when more than the one visibly pulsing row is in flight, the control reads `STOP ×3`. Hovering it lights the dashed rule from the control to the right edge: the span that lights is the section, and the section is what will be stopped. The history link keeps its own colour, because it is not implicated.
- **The panel's only bordered control is gone with it,** and so is the filled square that prefixed it — a filled square in this panel is a status lamp, not a verb.
- **The file-and-branch line depended on which page you left open.** The cache holds the answer under the key of a component that proved it — but at boot the panel could only look for keys on the page already loaded, because loading every page to print a label is not a trade worth making. Open the file on a page whose components were not the ones that resolved it, and the lineage was simply absent, with the right answer sitting in storage the whole time. It is matched on the document's name now: a label, painted from whatever the cache last learned, while the identity that actually gets addressed stays the one this session resolves for itself.

## 0.7.5

- **A cached answer now says which release worked it out.** The plugin's cache is read before anything else, so a wrong answer written by an older server outlives the fix that corrects it — 0.7.3's lineage fix was overwritten by a still-running older process three times in one afternoon before anyone noticed the cache was the culprit. Answers are stamped, and only this release's own are trusted; the plugin sends its candidate keys alongside a cache hit so a rejected answer can be redone in the same round trip. When it can't — the server updates itself and the plugin only changes when the designer re-imports it, so meeting an older plugin is ordinary — the foreign answer is kept rather than failing outright.
- **The idle row's mark moved to the front.** Every row in the activity feed leads with its mark; the "awaiting commands" line trailed its cursor, the one line in that column facing the other way.
- **The panel screenshots show the panel that exists now.** Re-rendering them produced byte-identical files, which was the finding: the seeded state showed none of what the panel had learned to say. They now carry the file-and-branch line, the kit the rules came from, law counts belonging to a file that has been worked rather than opened yesterday, and a live top row with a real progress message.

## 0.7.4

Three ways of saying "there is nothing here" about something that is there.

- **A library you cannot read is not a library that isn't there.** Discovery tries each asset key on two endpoints, and the one that does not match its kind answers 404 by design — so the rule that recognised a permission failure, which required *every* status to be 401/403, could never fire. Every refusal came back as "every candidate 404'd". A real design system was reporting no libraries while Figma was refusing twelve of twenty-four probes. The two failures are now told apart: a dead token, or a token that simply is not a member of that library's team.
- **A library the file has drawn nothing from cannot be resolved at all** — there is no key to probe, and no public route from a variable collection to its file key. Those are named now, with the one step that fixes it: drop a single component from that library onto the canvas and rescan. It can be deleted straight after; the keys it yields stay valid.
- **And a file that uses no remote assets was told its candidates had 404'd.** It had none.
- **The panel: the evidence row's mark was 6px in a 10px column,** so a bulk-write row's text sat four pixels left of every other row's. The square now sits inside the same cell as the tick, centred the same way. The branch name grew from 10px to 12px — small enough to stay the file name's qualifier, large enough to read — and the file card can no longer lose the file name entirely to a long branch.

## 0.7.3

0.7.2 fixed the half of the lookup that could not find the keys. This is the other half, which found them and then threw the answer away.

- **A branch reported itself as the main file.** The component endpoint is documented to return `file_name` and does not, so the fallback took the *branch's* own name for the file's — and the very next line asks whether those two differ before going to look for a branch. They could not differ; they were the same value. The branch list was never fetched, `manage_comments` addressed the parent file, and three pins on a branch came back as an empty list. The name is now read from the file endpoint, which is the only place it actually arrives and which carries the branch list in the same response.
- **The cached wrong answer had to go with it.** Identity is read from the plugin's cache before anything else, so 0.7.2's mistake would have outlived its own fix on every machine that already ran it.
- **One failed lookup used to end the matter for the whole session.** The probe latched on its first attempt, so reloading the plugin, opening another file, or storing a token mid-session left the panel blank until the AI session itself was restarted. Only success latches now; failure gets a few more chances and then stops asking.

## 0.7.2

The lineage lookup worked on a scratch file and found nothing in a real one.

- **A design system does not park its components at the top of a page — it files them in sections.** The key probe read only each page's direct children, so a file publishing sixty component sets reported that it published none, and the panel's file-and-branch line stayed empty for the second release running. It walks now, skipping what cannot hold a publishable component: instances, and the inside of a set, whose children are variants carrying keys that are not the set's.
- **What made this survive a release is worth more than the fix.** The chain was proved by hand with a recursive search, then implemented with a single-level loop — two different pieces of code, only one of them ever run against the real file. And 0.7.1's verification used a scratch file, where a fixture sits exactly where the naive loop would find it. A structure simple enough to test quickly is a structure that cannot fail the way the real one does.

## 0.7.1

0.7.0 shipped three things that had never once run. This is what an hour of actually running them found.

- **The file-identity handler threw the moment it was called.** It walked every page's children, and under `documentAccess: dynamic-page` a page that is not the current one throws until it is loaded — so the lineage the panel was built to show could never arrive. Pages are loaded one at a time now, and only until enough component keys are in hand: a probe needs a handful, and a fifty-page file should not pay for all of them. The panel's first paint stays free — it reads only the page already open, and lets the session's own probe fill in the rest.
- **Nothing ever asked which file this was.** `resolveFileIdentity` had exactly one caller, `manage_comments`, so the lineage stayed blank in any session that never touched comments — and blank forever on a machine that never touches them at all. The first command that reaches the plugin now triggers the lookup once, and fails silently when there is no token, nothing published, or no branch to find.
- **The same page-loading trap sat in `audit_component_properties`,** where it would have been quieter still: `validate_design_rules` catches a handler's error and moves on, so the new `property_wiring` rule would have vanished from the report rather than failing. It loads the page it needs now. This one was already in the pitfall registry, hint and all — the entry says so plainly, and two handlers written the same afternoon walked into it anyway. It now also records what makes it bite late: `getNodeByIdAsync` succeeds on an unloaded page, and whatever ran before you has often loaded it already, so the same code passes in one session and throws in the next.
- **A comment pinned to empty canvas reported no position.** Its node is the page itself, a page has no bounding box, and the offset was dropped along with it — but for that pin the offset *is* the canvas coordinate.

## 0.7.0

Things that looked fine and did nothing — a lamp lit for a dead token, a switch wired to no layer, a lock that came back off, and an auto-detect that had never once succeeded.

- **Relai finds the wiring that isn't there.** A component set can declare a property no variant references: the panel shows the control, the designer toggles it, nothing happens, and nothing is ever raised. `execute_figma` reports it now, and `validate_design_rules` gained a `property_wiring` rule for the same fault. A second rule catches the one that produced it more than once — `clone()` downgrades a SLOT child to a plain FRAME and drops its `slotContentId`, so a copied variant loses its slot while looking identical to its siblings. Documentation had already failed at this twice: neither fault throws, so only a declared-versus-referenced comparison finds them. Reaching one of the four dead properties in a real design system took a single scan.
- **The plugin can finally say which file it is looking at.** `figma.fileKey` is gated to private organisation plugins, so a Community plugin always read `null` and "auto-detected from the open plugin when possible" was never once possible. It is resolved the long way now — a published component's key names the main file, and the branch list names the branch. That last hop is not bookkeeping: comments live per branch, so three pins on a branch used to come back as an empty list from the parent file. The answer is cached in the plugin's own storage, never in the designer's file.
- **A comment is somewhere, and now it says where.** `client_meta` arrives in four documented shapes plus at least one undocumented field, and everything but `node_id` was being thrown away — a pin on a component and a pin on empty canvas read identically, and a region comment covering an area did not report that it was a region. It is passed through whole, and each pin is resolved to a node, a page and a canvas position, because an offset inside an unknown frame locates nothing.
- **The access-token lamp reports whether the token works, not whether one exists.** An expired token lit green while every REST call failed, and library discovery told you "every candidate 404'd" about a run of 403s. Validity is checked once at startup and again the moment Figma refuses a call.
- **The scope lock covers a page, and survives a reload.** A PAGE cannot be selected in Figma, so there was no way to say "only this page" — flipping the switch with nothing selected now means exactly that. And the lock persists: coming back off after a plugin reload is a safety regression, not a convenience.
- **"The Figma plugin is not open" stops being said about a plugin that is open.** Presence was cached and only ever refreshed by a pushed event, so a plugin that closed and reopened could leave the cache stuck on false — while `join_room`, which asks the relay instead of trusting the cache, listed it happily. It asks now.
- **The panel says which branch, how far along, and what is moving.** The file card carries the parent file with the branch trailing behind a git-branch mark that never gets truncated; progress stops being a bare number; and the activity feed opens and closes for a row instead of jolting, with a mark that breathes while a command runs. Three more pitfalls, 57 now, including the one where a retired variable keeps resolving and keeps rendering because a consumer scan stopped at the first instance.

## 0.6.5

Six more pitfalls, 54 now — every one of them found by taking components apart, and four of them by getting it wrong first.

- **What a clone forgets and a deletion leaves behind, part two.** `componentPropertyReferences` cannot be written on a layer inside a nested instance — but the fills, text and visibility on that same layer can, so filtering sublayers out of a paint loop leaves half the job done and raises nothing. And deleting a layer from a component can orphan instance-side overrides on layers you never touched: the component still renders correctly, which is exactly why nobody notices.
- **Two ways a size stops meaning what you think.** Setting `layoutSizing* = "FIXED"` right after `insertChild` freezes a node at whatever the row just stretched it to, not the size it wants. And a component that sizes itself from the inside must not be re-sized from the outside — where a wrapper hugs a child bound to size tokens, the wrapper's *lack* of bindings is the mechanism, and binding it "to be tidy" pins one size across every variant.
- **Two facts about the API worth knowing before you design around them.** SLOT properties are per-node, and giving two of them the same name does not merge them — so content placed in one variant's slot cannot survive switching to a variant that owns the other. And after a long editing session `findAll` keeps enumerating instance sublayers whose ids no longer resolve; the document is fine, the list is stale, and a plugin reload clears it. That one carries a runtime hint.

## 0.6.4

Four more pitfalls, 48 now — all of them from one afternoon of taking a component set apart and putting it back.

- **What a cloned variant forgets, and what a deleted one leaves behind.** `component.clone()` drops every `componentPropertyReferences` the moment it leaves the set, and appending it back does not restore them: you get a variant whose label, toggles and swaps are dead while every layer still shows the value it had, so it looks right. And deleting a variant turns the instances that pointed at it into ghosts — they keep reporting the dead variant's name, lose the set's axes, and swallow `setProperties` without an error. That one carries a runtime hint, so the fix now arrives attached to the error.
- **Two smaller traps that both end in a token that looks bound and isn't.** Component property keys are `name#id`, but the name may itself contain `#` — split on the first one and an icon component's two duotone slots collapse into a single base name, so only one of them ever gets wired. And writing a plain value over a property whose value is a variable alias returns clean and changes nothing; there is no unbind, only `resetOverrides()` and rebuilding what it took with it.

## 0.6.3

The plugin comes from a release now, and the package page had to be republished to say so.

- **Install the plugin by importing its manifest**: download the zip from the latest GitHub release, unzip, then **Plugins → Development → Import plugin from manifest…** in the desktop app. Figma's review guidelines rule out plugins that require a separate package to manipulate Figma, so that is the public entrance. Nothing about the MCP server changes — it is still `npx -y figma-relai`.
- **A docs-only change earned a version bump for once**: npm refreshes a package page only on publish, so a README correction that matters — an install path that no longer exists — cannot wait for the next feature.

## 0.6.2

Two faults a written rule can state but never catch, and a switch that used to disarm itself.

- **`validate_design_rules` measures what the conventions can only ask for.** `dimension_stability` compares every variant that differs only in a state axis and fails when the box moves — the reason a page twitches each time something is toggled. `text_can_grow` reports fixed-size text inside auto-layout, because a box that cannot grow clips the longest value, which is the one nobody previews. A design system can write "don't change size when the state changes" and stay wrong for months; only measurement settles it.
- **A ruleset package now carries `autoRestore`, and re-importing never turns it off.** The switch is what heals a file after a branch merge discards its law, and importing a package exported before it was enabled used to silently disarm exactly that. The local switch wins on re-import.

## 0.6.1

A design system's real debt is invisible: tokens nobody binds, and the audit that failed to see the bindings that exist.

- **`analyze_design aspect:"token_debt"`** names two failures that never look wrong on the canvas: a component token that aliases *another component's* token — inheriting changes nobody meant to send it — and a token no node binds at all. Which groups count as foundations comes from the file's own alias graph, not a hardcoded list of names, so a file that calls its primitives something else still gets a straight answer.
- **The census stopped missing bindings it never knew to look for.** Effects, layout grids, gradient stops, local styles, and a component property's value each hide variable references somewhere the old walk didn't reach. On the file that prompted this, reading only the obvious place accused thirty live tokens of being unused.
- **Nothing is called unused until every page has been walked.** The scan is chunked, and the pages a chunk didn't see can't convict a token — a half-scanned file must never accuse a live one.
- **The warning arrives with the token, not with the audit.** `manage_variables action:create` without scopes answers with the scope the token's own name implies — `Card/border-radius` reads as `CORNER_RADIUS`, `Link/text-color/hovered` as `TEXT_FILL`. A token born at ALL_SCOPES is offered for every property in the file, and it costs nothing to narrow in the same breath and a hundred edits to narrow later.
- **`validate_design_rules` gained the two faults that look perfect on the canvas**: `token_scopes` (a bound token still at ALL_SCOPES) and `token_borrowing` (a token that aliases another component's token, inheriting changes nobody meant to send it). Both are node-scoped, so a component can be checked the moment it is finished. They share one alias graph with the file-wide report — a criterion kept in two places becomes two criteria.
- **Two more pitfalls, 44 now.** A variable bound to a component property's VALUE is invisible in `boundVariables`; and "Plugin runtime aborted" is out of memory rather than a timeout — reading `componentProperties` across a large file is the fastest way to earn it.

## 0.6.0

Everything here came from a designer's write-up of one afternoon spent building a Progress Bar — the round-trips that cost the most, and the errors that explained the least.

- **A token can be born with all its modes.** `manage_variables action:create` takes `valuesByMode`, keyed by mode NAME (`{"Brand A": {...}, "Brand B": {"aliasOf": "Color/gray/500"}}`), and `aliasOf` resolves a variable by name. A three-brand token used to be a create plus one alias per mode; building 76 of them is what made the case.
- **Component properties stopped needing a script.** `add_property` declares a TEXT/BOOLEAN/INSTANCE_SWAP property — on the SET, redirecting there automatically when you hand it a variant, because a property added to one variant either fails or leaves its siblings behind — and `bind_property` points a layer's `characters`/`visible` at it, in every variant at once with `layerName`. The reference is the part everyone forgets: a property nothing points at looks like it works until a designer flips it and nothing moves.
- **A new page can land where it belongs**: `manage_pages action:create` takes `afterPageId` or `index` instead of always appending to the bottom of a forty-page file.
- **A section comes out styled.** `create_node type:section` now takes `fillColor` / `strokeColor` / `cornerRadius`. Figma's default section is a 2px-radius box with a 10% black stroke, which matches no design system anywhere — and the fix belongs in the file's own conventions, not in a preset named after somebody's design system.
- **A screenshot can be read without eyes.** Alongside the image, `screenshot` reports the node, its size, its child count and its dominant colors — because a team allowlist that strips vision leaves the assistant staring at a blob it cannot describe.
- **Asking a variant about its properties answers instead of throwing.** `get_props` on a variant returns the set's definitions with a note saying where they came from; the AI reaching up from a selection is the normal move, not an error.
- **Four more pitfalls** (41 now), all from the same afternoon: `figma.root.findAll` needs `loadAllPagesAsync` first (and page-scoped work never does); `instance.mainComponent` is a sync read that dynamic-page mode blocks; a variant owns no component property definitions; and applying a text style changes the node's font, so a `characters` write right after it can throw for a font nobody loaded.
- **The link's honesty improved on both ends.** A session that starts while Figma is still dialling waits a moment for the plugin instead of failing its first question, and a command interrupted mid-flight now says it may already have applied — the server never retries a write on your behalf.

## 0.5.5

The panel meets you in your own language — and stops spacing it by hand.

- **A fresh install opens in your language, not in English.** The panel used to start in English on every new machine and wait to be told otherwise; it now reads the app's own language on first run — Japanese and Chinese are recognised, anything else stays English. Your explicit choice still outranks it and still persists, and a panel that has never been told stays free to follow the environment.
- **Importing a kit from a hand-written conventions file says what's missing.** A markdown doc that was never produced by `export` has no `relai-ruleset:` frontmatter, and the old error stopped at naming that fact. It now offers both ways forward: import it with a name, or paste a frontmatter block on top.
- **The panel stopped hand-typing its Japanese and Chinese spacing.** Every gap between CJK and Latin used to be a literal half-width space in the string — uneven by hand (`10レイヤー` had none while `MCP サーバー` had one) and wrong in every other context. The strings are now written without them and `text-autospace` puts back the 1/8 em the typography actually calls for, which is what the site has always done; `applyI18n` sets the document language so the engine knows which rules to run.
- A pitfall's advice sharpened: an atom escapes the variant-set text sync only if its variants are standalone components rather than a set of their own.

## 0.5.4

Writing the law now says what it did to the kit.

- **Writing the law into a file that follows a kit now says so.** `manage_conventions action:set` checks the kit link afterwards and, when the two have just forked, names the kit and both directions — push sends the file's law up, leaving it keeps the difference local. It never pushes on its own: which way the law travels is the designer's ruling, and the panel's "update" button runs the opposite way and would overwrite what was just written.
- **Two pitfalls from a component-set text repair** (37 now): text edits inside a component set propagate to every variant — style, decoration and fills alike, at node level and via `setRange*`, with layer names offering no escape — so per-size typography has to be applied before `combineAsVariants` or moved into its own atom; and `leadingTrim` written on a node detaches its text style, stranding the style's typography variables on the node (bind the parent's height to the leading variable instead).

## 0.5.3

The catalog finds the library by itself, and starts naming components instead of variants.

- **The library catalog stopped asking for a URL, and stopped hiding the components that matter.** `get_design_system` now resolves every library this file consumes on its own: a published asset knows its home file (`GET /v1/component_sets/{key}` → `meta.file_key`), and the plugin already hands out keys off nodes in the file, so the loop closes without anyone pasting a link. A token is the only requirement now. Two API rules make the probe work and both cost a real afternoon to learn: `.`-prefixed assets are never published, so their keys 404 everywhere; and a component SET's key resolves only at `/component_sets`, never at `/components`. Worse, `/files/{key}/components` returns the individual VARIANTS — `size=md, state=default` — so the old catalog listed 933 variant rows and not one of the 34 component sets a designer actually names. Sets are now first-class and variants are folded away with a count. This is not cosmetic: a `TextArea` sat published in a design system while the panel below it was hand-built from a stretched `Text Field`, because the file had never placed the real one and nothing could see past what the file already used.
- **Four scars from a real library migration, now spoken as error hints.** A component property's identity is its `#id` suffix, not its display name — renaming `show label#4525:247` to `hasLabel#4525:247` in the library keeps every instance override alive, and only VARIANT axes, which carry no id, fall back to a default; auditing a migration means snapshotting the axes and leaving the rest alone. `importComponentSetByKeyAsync` hands back the file's LOCAL copy, so a stale component reads as authoritative — ask REST what is actually published. `Plugin runtime aborted` is an out-of-memory from deep-wrapping properties across tens of thousands of nodes, not a timeout, and it now says so instead of looking like a hang. And GRID auto-layout: anchor indices are readonly (`setGridChildPosition`), track-size arrays reject assignment while the counts are writable and each `GridTrackSize` has its own setters.

## 0.5.2

The token stops living in a config file, and the panel learns to say when it is missing.

- **The token has a home that isn't a config file.** `npx figma-relai login` verifies a personal access token against `/v1/me`, names the account back to you, and writes it to `~/.figma-relai/credentials.json` at mode 0600; `logout` removes it. The token is read by the MCP server process only — it never travels the relay socket, because a credential with account-wide file read has no business on a port any local process can dial. `FIGMA_TOKEN` in the MCP config still works and still wins, so nothing existing breaks. The token never arrives as an argv value: piped stdin or a hidden prompt, since argv lands in shell history and in every `ps` on the machine.
- **No-go zones stopped going quiet inside `execute_figma`.** Guards blocked code execution when the *current* page was off-limits, but code that reached across to another guarded page passed without a word — while the scope lock, facing the identical blind spot, had always reported it. Arbitrary code can't be intercepted up front, so guards now lint the same way afterwards: touched nodes living on a no-go page come back as `GUARD VIOLATION`. Detection, not prevention — the same honest limit the scope lock carries.
- **The panel shows whether the token is there — an ACCESS TOKEN pill, held apart from RELAY and AGENT.** Those two are this session's plumbing; the token is your account, so it sits at the right edge under Figma's own mark. "TOKEN" alone would have read as a design token in a panel full of variables. The pills also went quiet: each carries a Phosphor mark now, and a green lamp says everything a word would — only WAITING, RETRY… and NONE spell themselves out, with the full reading in the tooltip. The plugin now sends the relay's own `hello` probe on connect and the relay answers with what its host process can reach. Presence only, never the value: a credential with account-wide file read has no business crossing a port any local process can dial. NONE is clickable and opens a panel that names what stays locked and hands over `npx figma-relai login` to copy — a silent clipboard write was too quiet to read as an answer. The chip hides itself entirely when the relay cannot know (standalone relay, or the link is down), because a confident "NONE" would be a guess.
- **An unknown command says so instead of going silent.** Any word the CLI didn't recognise fell through and started the stdio MCP server, which prints nothing and waits on stdin forever — so a typo, or a subcommand newer than the copy npx happened to fetch, looked exactly like a hang. It now names the word, lists what exists, and points at `npx -y figma-relai@latest` for the version-skew case.
- **`doctor` stopped lying about what the token unlocks.** It said "everything works except comments" — untrue since library catalogs started needing it too. It now names the source (env or file), reports the file's mode, and warns if that mode is looser than 0600.
- **Enabled libraries' variables are readable at last.** `get_design_system` always claimed to report them; the plugin was never allowed to ask. `figma.teamLibrary` requires `"permissions": ["teamlibrary"]` in the manifest and it was missing, so every call came back "teamlibrary permission not specified" and the library-collections list stayed empty. Component catalogs are a different story and unchanged: the Plugin API offers no way to enumerate a library's components — keys only come off nodes the file already contains — so a full catalog still needs `FIGMA_TOKEN` plus `libraryFileUrl`.

## 0.5.1

One afternoon of real kit use, three corrections.

- **The rules row tracks the law live.** Restoring from a kit filled the file but left the row saying "add"; an agent rewriting the conventions never moved the drift state. Every law change now refreshes both halves of the row — content and kit status — and the drawer's restore-on-link guard reads fresh truth instead of a stale cache. Seeded precedents also flow through the memory write path now, so the MEMORY list and the recall index update on restore.
- **Deleting the kit in use says one sentence.** The rules stay — they are the file's own — but the panel used to drop the kit's name without a word, which read as a stuck display. A `FILE ›` card now marks the moment: "Kit “core” was deleted. My rules are my own — they stay."
- **"Follow" retired.** A kit is not a feed — you use one, or none. The radio list, the first-run question and the READMEs now say *use* (使う/使用); ten dead vocabulary keys, including the never-shown "in sync", left with it.

## 0.5.0

The law gets a home. One designer usually runs one product; its files share the same rules — and Figma silently discards file-carried law on every branch→main merge. This release answers both.

- **Kits** (`manage_rulesets`, the 33rd tool). Save a file's rules under a name; other files follow it. A followed file that opens with its law wiped heals — one click, or automatically with the kit's auto-restore switch on. Drift never resolves itself: update (kit→file) and publish (file→kit) both wait for you. Promote a single precedent into the kit (↑ in the MEMORY list) and every follower inherits it. Export/import as a markdown package. Choosing is exclusive and visible: a radio list with "follow none" as a first-class option, the followed kit unfolding in place.
- **The file speaks in moments, not vocabulary.** Three cards signed `FILE ›`, built like the approval card: "My rules are gone — put them back from “core”?" · "My rules differ from “core” now." · "I have no rules yet. Follow “core”?" One question at a time, in your words, using the kit's name instead of concepts. The panel's steady state teaches nothing and needs nothing learned.
- **Session history.** Every write lands in a per-machine timeline (last 500): grouped by session, click a row to jump to the layer, bulk operations flagged. "What did the agent touch that day" survives past the live feed.
- **Rule proposals.** When the agent reads an enforceable sentence in your conventions ("never touch the Cover page"), it can propose the promotion — a card with the quoted reason; the guard turns on only when you accept, and the acceptance is recorded as a precedent.
- **Panel reorganized by who the information belongs to.** Session plumbing became two quiet pills (RELAY · AGENT); the file card carries the file's name and its law, with the rules' origin as a label on the RULES row (`RULES  core · view`); the room moved next to Disconnect. Empty rules now show "add" with guidance instead of hiding the row. A gentle check-up reminder appears when the last full audit is over a week old.
- **CJK input fix:** the IME's conversion-Enter no longer triggers save in the kit and precedent inputs.
- Skills teach the new machinery in-band; `manage_variables action:snapshot` pairs with kits for before/after accounting.

## 0.4.2

Everything in this release was harvested from one long day of real design-system surgery — each fix is a scar with a story.

- **`join_room` with no arguments lists the connected plugins** (room + file name). The relay always knew; now you never have to read a room name off the panel and type it by hand.
- **Target sizes follow WCAG 2.5.8.** The interactive-target rule now defaults to the 24px AA minimum (desktop); pass `platform: "mobile"` for the 44px profile — on `analyze_design`, `analyze_accessibility` and `validate_design_rules`. Pages, sections and documents are exempt: a page named "Button" no longer fails at 0×0.
- **Contrast verdicts compare at display precision.** A 4.46:1 ratio no longer prints the absurd "4.5:1 (minimum 4.5:1)" failure.
- **Ghost census covers whole files in one call.** `analyze_design aspect:ghosts` auto-chunks any number of pages server-side and merges the results; the plugin keeps its 10-page safety cap.
- **`manage_variables action:snapshot`** — a compact inventory of every collection and variable (name + type) in one call. Take one before a branch merge or bulk edit, diff after; born from a merge where 15 new variables could not be traced because no before-list existed.
- **Voice ignores section borders.** Figma sections carry a default hairline that says nothing about your design — it no longer pollutes the stroke signature.
- **Progress lives in the activity feed.** Long scans show percent and the current step on the running entry itself; the floating progress bar is gone. Long memory and no-go lists now scroll inside their panels.
- **Five new pitfalls (#26–30)** from live canvas surgery: bound stroke weights that render nothing, the frame-side four-field binding trap, variant clones escaping their set (severing references and demoting slots), the component-set error deadlock and its escape, and `setProperties` working on nested instances where bindings revert.
- Site and READMEs: the audit vocabulary in Japanese and Chinese now speaks plainly (no more 幽霊参照/就绪度/声纹 jargon); the SCENES section got its block boundaries back.

## 0.4.1

- **Two-tone wordmark.** The cream square from the mark now docks into the "a" of the panel wordmark — panel, site logo, og card and Community cover all carry the same identity.
- **Plainer words in the panel.** The confirmation hint counts layers, not nodes, in all three languages.
- **The file speaks, in the docs too.** The memory-and-precedents skill opens with the four-act shape of a surfaced precedent (said once → kept → touched → your words call a halt); the QA gate names precedent-protected deviations "waived by precedent" instead of re-flagging them.
- **README rewritten in all three languages.** "The file carries the law" is now its own section with a precedent strip; the architecture diagram's tool count is fixed (30 → 32); registration/vocabulary aligned with the site. No tool or logic changes in this release.

## 0.4.0

- **AI no-go zones (page guards).** Guard whole pages in the panel (or via `manage_pages` guard/unguard — agents may only do that when the designer asks). Writes into a guarded page are rejected at dispatch with a clear, named error; batch_execute's nested commands are covered too.
- **One confirmation dial, four stops.** The approval setting is now a single scale — OPEN (nothing asks; branch workflows) · RISK (ghost-making and irreversible ops ask: variable/style/collection deletes, detach, flatten, 10+-node deletions — the default) · BULK (+ code execution, big batches, wide fan-outs) · ALL (every write). Cards label taxed ops `ghost-risk` / `irreversible`. Legacy settings migrate automatically.
- **The file-law cluster.** RULES · MEMORY · NO-GO now sit together at the top of the panel — the laws that travel with the file — while Config below holds only session behavior.
- **Gauges.** `analyze_design` grows three aspects: `voice` (the file's statistical fingerprint — radius/spacing/type signatures, tokenized-paint and instance rates), `readiness` (0–100 agent-readiness with top gaps), and `ghosts` (census of references to soft-deleted variables, live-list criterion — born from a 30,251-reference production repair). `validate_design_rules` gains an advisory `voice_drift` rule that never fails a run: deviations may be intent — record a precedent, or align.
- **Bulk-write evidence markers** in the activity feed (10+ nodes / 10+ batch commands leave a flagged row + session-log event).
- **Gate-precedent denoising**: approval reasons no longer surface on every same-page write; they match only via direct node/variable refs.
- New skill `qa-gate` (eleven total): the review-moment full physical — readiness + ghosts + voice + health + tokens composed into one verdicted report; precedent-protected deviations are never findings. The memory skill now covers promoting repeated rulings into guards (ask-first) and digest-mode reporting that keeps skepticism cheap.

## 0.3.0

- **File memory (precedents).** Every file can now carry its own case law: single adjudications the designer made ("this deviation is intent, not drift"), stored in shared plugin data so they travel with the file to every future session from any AI client. `manage_conventions` grew four actions (`record_precedent` / `list_precedents` / `update_precedent` / `remove_precedent`), and `action:get` returns conventions and recent precedents in one call.
- **In-band surfacing.** Write results automatically carry precedents whose refs (variables, nodes, pages) the command touched — the file's private law arrives the moment it matters, same delivery lane as pitfall hints.
- **Approval gate, more legible + connected to memory.** The approval card now leads with the agent's stated intent (agents that give no description are called out), and an optional reason field turns your approve/reject into a recorded decision precedent.
- **Panel: MEMORY row.** One quiet line (count + view); the modal shows every precedent with delete, plus a manual "note a precedent" input. The record is yours — the panel is where you audit and prune it.
- **User-authored skills.** `~/.figma-relai/skills/*.md` (frontmatter: name/description, optional layer/provenance) load as MCP prompts with a `user:` prefix. `figma-relai doctor` gained a skills check; the manifest stays deterministic (machine-local skills excluded).
- New built-in skill `memory-and-precedents` (when to record, when not to, maintenance) — ten skills total.

## 0.2.8

- Plugin panel: activity-feed status marks are drawn icons instead of text glyphs, and the footer decos became the amber+cream docking mark — the plugin now carries the same identity as the website.
- New pitfall (25 total): Figma's VM omits the failing symbol in "not a function" errors; the commonest cause is API bleed from other agent stacks (`node.query()`, `figma.notify()`) — the runtime hint now says so.
- Verified fixed (no code change needed): document-overview style counts, deep token-coverage in validate_design_rules.

## 0.2.7

- Docs-only release to refresh the npm page: README (×3 languages) gains the project's position statement, a real-session receipt block (45,509 nodes scanned · 30,251 stale bindings → 936, zero visual change, numbers unedited), and an explicit data-path sentence (the relay is local; file contents move only between Figma, your machine, and your AI client). No code changes.

## 0.2.6

- Four new pitfalls from a production ghost-variable recovery (30k dead bindings cleaned in one design system file):
  - Deleted variables are soft-deleted ghosts: `getVariableByIdAsync` still resolves them with name and working values — aliveness means membership in `getLocalVariablesAsync()`.
  - Variables cannot be reordered via the API, and delete-and-recreate to reorder silently kills every binding in the file (bindings follow IDs).
  - A remote library text style dominates variable bindings — `setBoundVariable` snaps back until the style is cleared.
  - Binding writes inside instances silently revert; instance roots in a main are writable, and the two escape hatches are paints-array reassignment and range-level `setRangeBoundVariable`.

## 0.2.5

- npm publishing is now mistake-proof: bare `npm publish` fails with the correct command in the error (`npm run release -- --otp=…`); the release script places the root README/LICENSE before npm captures metadata, and a restored `prepack` keeps the tarball covered either way. (0.2.2–0.2.4 each missed the npm-page README a different way; this closes the case.)
- New pitfall: a freshly-converted Figma slot can still report `type: "FRAME"` to the Plugin API — match slot frames by name, never gate automation on the SLOT type.

## 0.2.4

- Plugin: redial immediately when the Figma window regains attention — backgrounded windows suspend the plugin iframe, freezing the 2s retry loop until now (the relay's staleness sweep would kick the silent socket; the full causal chain is recorded as a pitfall).
- Localization pass across the panel and READMEs: natural-Japanese rewrite of 8 panel strings and 12 README.ja passages; 6 panel strings and full-width punctuation normalization in Chinese; lock label renamed for clarity in ja/zh (選択範囲に限定 / 仅限选区).
- npm publishing: `npm run release` wraps publish so the root README/LICENSE are in place before npm captures metadata — lifecycle hooks alone proved too late, which is why 0.2.2/0.2.3 pages showed no README.

## 0.2.3

- `get_design_system` adds a top-level `TRUNCATED` note when a component list is capped, naming how many items are hidden and that usage-sorting cuts exactly the newest zero-usage components (the per-list field existed but proved missable in a real audit).
- `validate_design_rules` token_coverage now uses the `audit_colors` deep walk with node/prop counts in the message; the legacy shallow calculation (which reported 100% on component sets with unbound variants) remains only as a fallback for old plugin builds.
- npm package: README/LICENSE copy moved to `prepublishOnly` (earliest publish hook) — 0.2.2's tarball contained the README but the registry metadata was captured before `prepack` ran, so the npm page showed none.

## 0.2.2

- Plugin panel: the RULES row is now clickable — a read-only modal shows the file's conventions in full (monospace, selectable text; close via ✕ / backdrop / Esc). Conventions were previously visible only to connected AI clients.
- Panel layout: RULES joined the RELAY/AGENT status rows; the room line moved below as the quiet last line.
- Three pitfalls learned building a real component: Figma's slot feature has no Plugin API (scaffold + let the designer press ⇧⌘S); a converted SLOT node stops hugging (re-assert layout sizing); variantizing can silently pin a hug axis to FIXED (verify sizing modes after combineAsVariants).

## 0.2.1

Fixes and additions driven by a real design-system audit session (the tools were used in anger; these are the gaps that surfaced).

- **Fixed: style counts were always 0** in `get_document_overview` and `get_design_tokens` — the server expected a flat array from the plugin's `get_styles` but receives `{paintStyles, textStyles, …}`. Both shapes are now understood. The overview also stops reporting a misleading "0 components": component counts are marked unknown and deferred to `get_design_system`.
- **Fixed: shallow color audit.** `analyze_design aspect:color` walked only two levels and skipped `visible:false` paints entirely — hidden hardcoded fills on component variants passed as "100% bound". A new plugin-side `audit_colors` command walks the whole subtree in one round-trip and reports hidden unbound paints separately (`hidden: true`, counted in `hiddenCount`). Falls back to the legacy path against older plugin builds.
- **`set_properties` gains `fills` / `strokes`** — raw `Paint[]` passthrough, including `[]` to clear. Clearing a decorative fill no longer requires `execute_figma` (and an approval) for a one-liner.
- **`manage_components action:"reset_instance"`** — clear all overrides on an instance so it re-inherits its main component; returns property snapshots before/after so the caller can re-apply intended content. The manual recipe this replaces took three approvals.
- **`validate_design_rules` gains `orphaned_instances`** — flags instances whose main component was deleted (they survive on a detached internal copy and silently stop updating). Old plugin builds simply omit the rule.

## 0.2.0

Design-system intelligence and designer-side trust controls. All additive — no breaking changes. Tool count: 30 → 32.

- **`get_design_system`** — the "look before you draw" inventory: local components/styles/variable collections with usage counts, remote items the file already uses, and enabled libraries' variable collections. Honest three-tier model for imported libraries; full library catalogs via REST when `FIGMA_TOKEN` + `libraryFileUrl` are provided. `execute_figma` now steers UI building through the file's own system first.
- **Token drift**: `analyze_design` gains a `tokens` aspect — hardcoded colors (OKLab ΔE match) and numbers that visually equal an existing variable, each finding naming the variable to bind. `manage_variables action:"tokenize" fix:true` binds them in one pass.
- **Approval gate**: a plugin setting ("Ask before big edits": off / bulk / all) holds bulk writes and code execution until the designer presses Approve in the panel. Keepalive progress prevents MCP-side timeouts while the card waits; Deny returns the cancelled envelope.
- **Scope lock**: restrict edits to the current selection. Declarative commands are pre-checked (including batch sub-commands); `execute_figma` cannot be intercepted up front and is instead linted after the fact, with violations reported loudly — documented honestly.
- **Dry-run**: `batch_execute` and `set_properties` accept `dryRun:true` and return the exact command plan without touching the canvas.
- **File conventions** (`manage_conventions`) — a CLAUDE.md that lives inside the Figma file (shared plugin data): naming rules, spacing habits, do-not-touch areas. `get_document_overview` auto-includes it; the panel shows a RULES row when present.
- **Comment-driven tasks**: `manage_comments` list gains `since` / `unresolved` filters and a `checkedAt` cursor; a new skill documents the scan → claim → execute → report-back loop (polling, honestly labeled).
- Three new skill prompts: `design-system-first`, `janitorial-cleanup`, `comment-driven-tasks` (nine total).
- **CLI**: `figma-relai manifest` prints the machine-readable contract (tool JSON schemas captured from a real in-process MCP handshake, plugin commands, pitfalls; emitted to `docs/manifest.json` each build — drift-proof by construction and pinned by tests); `figma-relai docs [tool]` renders the same data for humans; `figma-relai doctor` triages the environment (node, relay ports, plugin presence, saved room, token).
- Plugin build target raised to es2017 after root-causing a launch-bricking sandbox crash: Figma's plugin VM cannot compile es2015's generator-lowered `await` inside a `for…of` head. A new test compiles every build in the same VM family so the class is caught in CI.

## 0.1.4

- The plugin's connected card now leads with the **file name**; the room name — infrastructure since auto-pairing, and a secret besides — moved to a small hover-to-copy line. Room listings carry the plugin's file name, so the multiple-plugins error reads `"Landing v2" (room …)` instead of bare room strings.
- Motion polish: named easing tokens replace the browser-default `ease`, the progress bar animates `transform` instead of `width`, and transitions declare explicit properties.
- Docs rewritten for their audience (designer-first README in three languages, truthful SECURITY.md, embedded-relay CONTRIBUTING).

## 0.1.3

Fixes from an adversarial smoke pass against live Figma:

- **Fix (critical): `execute_figma` broke on any `figma.create*` call** — wrapping the `figma` global in a Proxy violated Proxy invariants (its methods are non-configurable), throwing `proxy: inconsistent get`. Created-node tracking now uses deterministic sources instead (relai-created nodes plus node ids present in the script's return value), which also isolates concurrent scripts from each other.
- **Retracted: atomic rollback of failed scripts.** The undo-stack approach proved unreliable in practice; a false atomicity promise is worse than none. Errors no longer claim rollback; docs and the tool description now say plainly that partial changes persist — keep scripts small and idempotent.
- **Fix: presence fast-fail never fired after joining a room** (the join-time presence broadcast raced `currentRoom`); presence is now recorded per room, so commands in a plugin-less room fail in milliseconds instead of a 30s timeout.
- Fix: `relai.query` crashed on empty/garbage selectors — now matches nothing.
- New pitfall entry: nodes are non-extensible (`object is not extensible`) — use `setPluginData` or return the data.

## 0.1.2

- **`relai.*` sandbox helpers**: `execute_figma` scripts get a `relai` object alongside `figma` — `text()` (font-safe), `autoLayout()`, `set()` (ordering-safe), `hug()`, `focusRing()`, `page()` (content-based lookup), `query()` (CSS-like selector subset: types, name matchers, descendant/child combinators, comma), and `placeholder()` (construction veil for work-in-progress sections). The correct way is now the shortest way.
- **Atomic scripts**: a failed `execute_figma` script rolls back its partial changes (undo-step based) — errors leave the file untouched.
- **Silent-mistake lint**: nodes created by a script are checked after it runs; zero-ambiguity problems (spread shadows on a non-clipping frame) come back as `warnings` on the result.
- **Pitfall registry**: Plugin API arcana now lives in one place (`shared/src/pitfalls.ts`) and is delivered through two channels that can't drift — `execute_figma` errors carry the remedy as a `Hint:` (unloaded fonts, dynamic-page lookups, free-plan page limits, fragile name lookups, stale ids, …), and the same registry renders the Pitfalls section of the `figma-plugin-api` cheat sheet at build time.
- `execute_figma` accepts an optional `timeoutMs` (up to 300000) for scripts that create hundreds of nodes — the 60s default remains.

## 0.1.1

- Fix: on rapid server restarts (MCP client reconnect, successive CLI runs), the new process could hit the relay port-handoff window and stay disconnected permanently — host takeover now also runs when the initial connection fails, so the first command self-heals.

## 0.1.0

Initial release.

- **30 consolidated MCP tools** over a granular, precondition-checked plugin command layer: context/analysis/verification (semantic layer with summaries and recommended next steps), declarative editing (`set_properties`, `create_node`, `edit_structure`, `set_text`), design-system management (`manage_components` / `manage_variables` / `manage_styles`, library imports), assets, annotations, and `batch_execute`.
- **`execute_figma`**: run JavaScript against the Figma Plugin API in the plugin sandbox — gated by a persisted "Allow code execution" toggle in the plugin UI (default on); console output captured, results serialized through a node budget.
- **Embedded relay**: the MCP server hosts the WebSocket relay on 127.0.0.1:9055 (bind-or-connect; multiple MCP clients negotiate a host automatically, with takeover when the host exits). A standalone relay (`bun socket`) remains for remote setups.
- **Zero-copy pairing**: the plugin persists its room and auto-connects; the server persists it too, auto-rejoins after reconnects, and auto-discovers the plugin's room — `join_room` exists only to disambiguate multiple plugins. Presence is displayed in the plugin ("AI connected ✓") and turns plugin-absent timeouts into immediate errors.
- **Plugin UI**: English/Japanese toggle, live activity feed (status, duration, click-to-focus), Stop button with cooperative cancellation, reconnection without losing the connected view, tool list generated at build time.
- **Designer events**: selection/node/page changes are buffered (self-edits suppressed) and surfaced as `designer_events` on responses plus a `get_events` tool. `verify_visual` combines screenshot and property assertions.
- **Errors are actionable**: plugin errors carry command, node id, and node type; handlers validate preconditions (node types, auto-layout membership, dimension bounds, text ranges, gradient stops) and messages name the fix. Schemas reject impossible values at the MCP boundary.
- **Design health score**: `analyze_design` aspect `overall` runs all four audits and returns a weighted 0-100 score with per-category breakdown. Accessibility checks follow WCAG thresholds (3:1 for large text, 4.5:1 for body), factor fill/node opacity into contrast, flag text over image/gradient backgrounds, and catch sub-11px text.
- **Audit trail**: `get_events` scope `agent` returns the session's full command log (outcomes, durations); `diff_nodes` gains checkpoint save/compare to show exactly what changed on a node across an editing session.
- **Comments** (`manage_comments`): list/add/reply/delete file comments — including node-anchored ones — via Figma's REST API. Opt-in with a `FIGMA_TOKEN` env var; every other tool works without it. The file key is auto-detected from the open plugin when possible.
- Six skill documents ship as MCP prompts, including a Plugin API cheat sheet for `execute_figma`.
- MIT licensed; unit tests (`bun test`) and CI (build, typecheck, test).
