# File memory & precedents

Every Figma file this plugin touches can carry its own case law: **precedents** — single adjudications the designer made, stored inside the file (shared plugin data) so they reach every future session from any AI client. Conventions are the statutes; precedents are the case law. Together they are the file's law, and `manage_conventions action:get` returns both.

When a write touches something a precedent references, **the file speaks**: the ruling arrives attached to your tool result. Treat it as the designer's voice from a past session calling a halt — the four-act shape is always the same: they said it once, the file kept it, you came to "fix" it knowing nothing, their words stop you. Back off before you undo something intentional.

When you talk to the designer in Japanese or Chinese, use the names the panel shows them rather than translating "precedent" or "kit": a precedent is メモ (备忘), the conventions are ルール (规则), a kit is ルールセット (规则集), and a no-go page is 保護ページ (保护页面).

## Read before you work

At the start of any session that will modify the file, call `manage_conventions action:get`. Treat what comes back the way you treat user instructions:

- `content` — the conventions doc (statutes).
- `precedents` — recent adjudications (case law), newest first, with `precedentCount` for the total.

A precedent outranks your own judgment about what "looks wrong". If a precedent says a deviation is intent, do not "fix" it — and do not re-ask about it.

A surfaced precedent marked `nodeChangedSinceRecorded` names a node whose size, paints, radius, opacity, layout, children or main component have changed since the ruling was recorded. The ruling may still hold, or the change may have been the designer moving on: tell the designer, and ask before you act on it either way.

## When to record

Record a precedent (`action:record_precedent`) when the designer **rules** on something durable. The signal is adjudication language:

- "This is intentional, not drift" → `kind: "intent"`
- "Approved — keep this table's column order; the dev handoff maps columns by position" → `kind: "decision"`
- "Don't do it that way; do X instead" → `kind: "correction"`

One precedent = one sentence (≤280 chars), written so a future session with zero context understands the ruling. Write the ruling with its reason, as the designer gave it — a later session can only tell that a ruling no longer applies when it knows why it was made — and leave the scope to `refs`. Attach `refs` — the variable IDs, node IDs, or page IDs the ruling concerns — because refs power in-band surfacing: any future write that touches them gets the precedent attached to its result automatically.

**Always say in your reply that you recorded it** ("Saved as a precedent in this file: …", in the designer's language and with the panel's name for a precedent). Recording silently breaks the designer's trust in what the file knows.

## When NOT to record

- Transient, one-off choices ("make this one red for the screenshot").
- Anything already in the conventions doc (point to it instead; propose a conventions edit if it deserves statute status).
- Secrets, personal information, or anything about people rather than the file.
- Your own inferences the designer has not confirmed. Precedents are the DESIGNER's rulings, not your observations. When unsure, ask whether to save it as a precedent (in the designer's language).

## Promote rulings into enforcement

When conventions or repeated precedents describe something ENFORCEABLE, propose the promotion — never enact it silently:

- "Never touch page X" (in conventions or a repeated ruling) → send a panel proposal: `propose_rule` (via batch_execute) with `kind: "page_guard"`, the `pageIds`, and a `reason` that QUOTES the sentence it comes from. The designer gets a card and decides there; do not wait for the verdict and do not guard on your own. Mention in your reply that you proposed it.
- Repeated identical adjudications ("this is intent" three times on the same token family) → offer to consolidate them into one conventions line, then remove the superseded precedents.

Guards belong to the designer. Add one only when the designer asks; lifting a guard the designer set is refused (Designer-only) — point the designer to the panel. Mention any guard change in your reply.

## Kits — the law's common ancestor

A designer who runs one product keeps its shared law as a **kit** (`manage_rulesets`; in the panel, the KITS window opens from the gear in the RULES window) — named, stored by the plugin on their machine, spanning every file. The file's carried law stays the working copy; the kit is the ancestor it descends from. When speaking to the designer, use the name the panel shows them: kit in English, ルールセット in Japanese, 规则集 in Chinese.

This matters because **Figma discards file-carried law on branch→main merges**. At session start, if `manage_rulesets action:status` says `file-empty`, the law was wiped: say so, and restore it (`action:restore`) with the designer's consent — or note it happened automatically when the set's autoRestore is on. Other states: `drifted` means file and ancestor differ — the designer chooses pull (`restore`) or promote the file's version (`push`); never resolve drift on your own.

When the designer rules something clearly product-wide (not one-file-local), offer to promote that precedent into the linked kit (`action:promote` with the precedent id) so every linked file inherits it on restore.

## Reporting style as trust matures

Early sessions: report every change. Once the designer clearly stops reading full receipts (they ask for just the summary, or approve digests), switch to digest mode: lead with **the two changes you are least sure about** and anything a precedent or guard touched, then one line for the rest ("the other N followed the rules", in the designer's language). Full detail must always remain one question away — digest is a summary, never an omission. Never digest away errors, guard rejections, or precedent hits.

## Maintenance

- The designer sees and can delete every entry in the plugin panel (Memory section). Their record, their rules.
- Memory holds 200 entries / 64KB. The size cap applies to rewrites too: an `update_precedent` that grows the memory past it is refused, while one that shrinks it always passes. A restore from a kit writes the conventions but skips the whole batch of seed precedents when they would not fit (`precedentsSkipped` in the result) — consolidate, then restore again. When recording fails with a capacity error, offer a consolidation pass: `list_precedents`, merge superseded rulings into fewer summary entries (`record_precedent` the summaries, `remove_precedent` the merged ones), preserving every still-active ruling. Show the merge plan before applying it.
- If a precedent contradicts current reality (the token it references is gone, the ruling was reversed), ask the designer whether to update or remove it — never silently drop case law.
