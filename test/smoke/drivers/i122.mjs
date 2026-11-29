// 122 (0.8.3). tokenize matches in the modes a frame is in: with two collections of two
// modes each, a hardcoded color is compared with what each variable shows under the
// frame's explicit modes (the defaults elsewhere), aliases included. A frame whose red is
// a variable's value only in another mode is left alone, and fix:true does not turn it blue.
export const meta = { title: '122 tokenize matches in the frame\'s own modes' };

export default async function (ctx) {
  const mk = await ctx.script(
    `const rgb = (r, g, b) => ({ r, g, b, a: 1 });
     const prim = figma.variables.createVariableCollection("relai-smoke-122 Prim");
     const primA = prim.modes[0].modeId;
     prim.renameMode(primA, "A");
     const primB = prim.addMode("B");
     const p = figma.variables.createVariable("relai-smoke-122/p-color", prim, "COLOR");
     p.setValueForMode(primA, rgb(1, 0, 0));
     p.setValueForMode(primB, rgb(0, 0, 1));
     const sem = figma.variables.createVariableCollection("relai-smoke-122 Sem");
     const semX = sem.modes[0].modeId;
     sem.renameMode(semX, "X");
     const semY = sem.addMode("Y");
     const direct = figma.variables.createVariable("relai-smoke-122/s-direct", sem, "COLOR");
     direct.setValueForMode(semX, rgb(0, 1, 0));
     direct.setValueForMode(semY, rgb(1, 0, 1));
     const alias = figma.variables.createVariable("relai-smoke-122/s-alias", sem, "COLOR");
     alias.setValueForMode(semX, figma.variables.createVariableAlias(p));
     alias.setValueForMode(semY, figma.variables.createVariableAlias(p));
     const frames = [
       ["F1 default", [], rgb(0, 0, 1)],
       ["F2 prim-B", [[prim, primB]], rgb(0, 0, 1)],
       ["F3 prim-B-red", [[prim, primB]], rgb(1, 0, 0)],
       ["F4 sem-Y", [[sem, semY]], rgb(1, 0, 1)],
     ];
     const out = { collections: [prim.id, sem.id] };
     frames.forEach(([name, modes, color], i) => {
       const f = figma.createFrame();
       f.name = "relai-smoke-122 " + name;
       f.x = 52000 + i * 240;
       f.resize(200, 200);
       for (const [c, m] of modes) f.setExplicitVariableModeForCollection(c, m);
       const r = figma.createRectangle();
       r.name = name + " rect";
       r.fills = [{ type: "SOLID", color: { r: color.r, g: color.g, b: color.b } }];
       f.appendChild(r);
       out[name.slice(0, 2)] = { frame: f.id, rect: r.id };
     });
     return out;`,
    { note: 'two collections with two modes each, and four frames' }
  );
  const fx = mk.json?.result ?? {};
  ctx.check('made the four frames', ['F1', 'F2', 'F3', 'F4'].every((k) => fx[k]?.frame), mk.text.slice(0, 300));

  const matched = async (key, fix = false, frameId = fx[key]?.frame) => {
    const r = await ctx.call('manage_variables', { action: 'tokenize', nodeId: frameId, fix }, { note: `tokenize ${key}${fix ? ' fix' : ''}` });
    const rectFindings = (r.json?.findings ?? []).filter((f) => f.nodeName?.endsWith(' rect'));
    return { names: rectFindings.map((f) => f.variableName), findings: rectFindings, text: r.text };
  };
  const expected = {
    F1: [],
    F2: ['relai-smoke-122/p-color', 'relai-smoke-122/s-alias'],
    F3: [],
    F4: ['relai-smoke-122/s-direct'],
  };
  for (const key of ['F1', 'F2', 'F3', 'F4']) {
    const { names, text } = await matched(key);
    ctx.note(key, names);
    const ok = expected[key].length === 0 ? names.length === 0 : names.length === 1 && expected[key].includes(names[0]);
    ctx.check(`${key}: ${expected[key].length ? expected[key].join(' or ') : 'no match'}`, ok, names.length ? names : text.slice(0, 300));
  }

  // fix:true on a copy of F3 must leave its red unbound
  const copy = await ctx.script(
    `const f = await figma.getNodeByIdAsync(${JSON.stringify(fx.F3?.frame ?? '')});
     const c = f.clone(); c.x = f.x; c.y = 300;
     return { frame: c.id, rect: c.children[0].id };`,
    { note: 'copy F3' }
  );
  const c = copy.json?.result ?? {};
  const fixed = await matched('F3 copy', true, c.frame);
  ctx.check('fix:true binds nothing on the copy of F3', fixed.findings.length === 0, fixed.findings);
  const after = await ctx.script(
    `const r = await figma.getNodeByIdAsync(${JSON.stringify(c.rect ?? '')});
     const p = r.fills[0];
     return { color: p.color, bound: !!p.boundVariables?.color };`,
    { note: 'read the copy\'s rectangle' }
  );
  const paint = after.json?.result ?? {};
  ctx.check('the copy\'s rectangle is still red and unbound', paint.color?.r === 1 && paint.color?.b === 0 && paint.bound === false, paint);

  await ctx.script(
    `for (const k of ["F1", "F2", "F3", "F4"]) (await figma.getNodeByIdAsync(${JSON.stringify(fx)}[k]?.frame ?? ""))?.remove();
     (await figma.getNodeByIdAsync(${JSON.stringify(c.frame ?? '')}))?.remove();
     for (const id of ${JSON.stringify(fx.collections ?? [])}) (await figma.variables.getVariableCollectionByIdAsync(id))?.remove();
     return true;`,
    { note: 'cleanup' }
  );
}
