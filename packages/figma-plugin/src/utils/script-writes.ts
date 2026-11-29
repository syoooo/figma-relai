// Whether a script could have changed the file, read from its source alone.
//
// A script that threw tells the agent what happened to the file through this:
// one with no possible write changed nothing and can be fixed and sent again,
// anything else may have written part of itself before the throw. Calling a
// writing script safe to resend is worse than not knowing, so every doubt
// lands on "may write": an assignment to anything but a plain local object, a
// call whose name could change something, a call we cannot see the name of.

const IDENT = "[A-Za-z_$][\\w$]*";
const ACCESS = `(?:\\s*\\??\\.\\s*${IDENT}|\\s*\\[[^\\[\\]]*\\])`;
const ASSIGN_OP = "(?:\\*\\*|<<|>>>|>>|&&|\\|\\||\\?\\?|[-+*/%&|^])?=(?![=>])";

// A member assigned or stepped: `node.fills = …`, `n.x += 4`, `out[key] = …`, `n.y++`
const MEMBER_ASSIGN = new RegExp(`(?<![\\w$.\\]\\)])(${IDENT})(${ACCESS}+)\\s*${ASSIGN_OP}`, "g");
const MEMBER_STEP = new RegExp(`(?:\\+\\+|--)\\s*(${IDENT})(${ACCESS}+)|(?<![\\w$.\\]\\)])(${IDENT})(${ACCESS}+)\\s*(?:\\+\\+|--)`, "g");
// The same on something that is not a plain name: `(await get()).name = …`
const COMPUTED_ASSIGN = new RegExp(`[)\\]]${ACCESS}+\\s*${ASSIGN_OP}`);

// Calls whose name says they may change the file. Over-matching is the point:
// `seen.add(id)` matches too, and is let off only when `seen` is a local literal.
const WRITE_VERB =
  "(?:set|create|remove|delete|insert|append|add|rename|reset|detach|swap|combine|group|ungroup|flatten|union|subtract|intersect|exclude|resize|rescale|clone|import|move|commit|publish|edit|outline|assign|define|apply|call|bind)\\w*";
const METHOD_CALL = new RegExp(`(${IDENT})?((?:${ACCESS})*)\\s*\\??\\.\\s*${WRITE_VERB}\\s*\\(`, "g");

// Ways to reach the API this reading cannot follow
// (a method taken off its node and called bare, `const { remove } = node`, shows
// as a bare call with a writing name).
const HIDDEN = new RegExp(
  [
    "\\beval\\s*\\(",
    "\\bFunction\\s*\\(",
    "\\bReflect\\s*\\.",
    "\\bwith\\s*\\(",
    "figma\\s*\\[",
    "[\\])]\\s*\\(",
    "\\brelai\\s*\\.\\s*(?!query\\s*\\()[\\w$]+\\s*\\(",
    "\\bimport\\s*\\(",
    `(?<![\\w$.])(?!(?:set|clear)(?:Timeout|Interval)\\b)${WRITE_VERB}\\s*\\(`,
  ].join("|")
);

/**
 * Names the script declares once as a fresh object, array, Set or Map, and
 * never binds again — writes to those touch the script's own data only.
 * A name that is also a parameter, re-declared, re-assigned or destructured
 * somewhere is not counted, since it may be a node there.
 */
function localLiterals(code: string): Set<string> {
  const out = new Set<string>();
  const declared = new RegExp(
    `\\b(?:const|let|var)\\s+(${IDENT})\\s*=\\s*(?:\\{|\\[|new\\s+(?:Set|Map|WeakSet|WeakMap|Array|Object)\\b)`,
    "g"
  );
  for (const match of code.matchAll(declared)) {
    const name = match[1];
    const n = name.replace(/\$/g, "\\$");
    const bindings = code.match(new RegExp(`(?<![\\w$.])${n}\\s*=(?![=>])`, "g"))?.length ?? 0;
    const declarations = code.match(new RegExp(`\\b(?:const|let|var)\\s+${n}(?![\\w$])`, "g"))?.length ?? 0;
    const elsewhere =
      new RegExp(`[(,{]\\s*(?:\\.\\.\\.)?${n}\\s*(?=[,)}=:])|(?<![\\w$.])${n}\\s*=>|\\bcatch\\s*\\(\\s*${n}\\b`).test(code);
    if (bindings === 1 && declarations === 1 && !elsewhere) out.add(name);
  }
  return out;
}

/** True unless the script has no way, as written, to change the file. */
export function scriptMayWrite(code: string): boolean {
  if (HIDDEN.test(code) || COMPUTED_ASSIGN.test(code)) return true;
  const local = localLiterals(code);
  // One step off a local literal is the script's own data; anything deeper
  // (`out.node.name = …`) may be a node it put there.
  const ownData = (root: string | undefined, chain: string) =>
    !!root && local.has(root) && (chain.match(new RegExp(ACCESS, "g"))?.length ?? 0) === 1;
  for (const m of code.matchAll(MEMBER_ASSIGN)) if (!ownData(m[1], m[2])) return true;
  for (const m of code.matchAll(MEMBER_STEP)) if (!ownData(m[1] ?? m[3], m[2] ?? m[4])) return true;
  for (const m of code.matchAll(METHOD_CALL)) if (!ownData(m[1], `.x${m[2]}`)) return true;
  return false;
}
