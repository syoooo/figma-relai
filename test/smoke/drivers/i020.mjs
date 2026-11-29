// 20. verify_visual on an edited node returns a screenshot the AI can see and a
// field-by-field verdict. What Figma renders is checked in Figma only: the PNG is
// decoded here, measured, and kept next to the results for a person who wants a look.
import fs from 'node:fs';
import path from 'node:path';
import { imageOf, readPng } from '../lib/figma.mjs';

export const meta = { title: '20 verify_visual returns a real screenshot and per-field results', fake: false };

export default async function (ctx) {
  const fr = await ctx.call('create_node', { type: 'frame', x: 47000, y: 400, width: 120, height: 80, name: 'relai-smoke-020', fillColor: { r: 1, g: 0, b: 0 } }, { note: 'a red frame' });
  const id = fr.json?.id;
  ctx.check('frame made', !!id, fr.text.slice(0, 200));
  if (!id) return;
  try {
    const dot = await ctx.call('create_node', { type: 'ellipse', parentId: id, x: 20, y: 20, width: 40, height: 40, name: 'relai-smoke-020-dot', fillColor: { r: 0, g: 0, b: 1 } }, { note: 'a blue dot inside' });
    ctx.check('dot made', !dot.isError, dot.text.slice(0, 200));
    const edit = await ctx.call('set_properties', { nodeIds: [id], properties: { cornerRadius: 8 } }, { note: 'edit: corner radius 8' });
    ctx.check('edit applied', edit.outcome === 'applied', edit.code);

    const v = await ctx.call('verify_visual', { nodeId: id, expected: { width: 120, height: 80, cornerRadius: 8 } }, { note: 'verify_visual, all expected values right' });
    const img = imageOf(v);
    ctx.check('the result carries a PNG image block', img?.mimeType === 'image/png' && !!img.data, { blocks: v.raw?.content?.map((c) => c.type) });
    const fields = v.json?.fields ?? [];
    ctx.check('three fields, each matching', fields.length === 3 && fields.every((f) => f.match === true), fields);
    if (img?.data) {
      const file = path.join(ctx.opts.outDir ?? '.', 'i020-verify.png');
      fs.writeFileSync(file, Buffer.from(img.data, 'base64'));
      ctx.note('screenshot', file);
      const png = readPng(img.data);
      ctx.note('png', { width: png.width, height: png.height, decoded: png.decoded });
      ctx.check('the image is the frame at scale 1 (120 × 80)', png.width === 120 && png.height === 80, { width: png.width, height: png.height });
      if (png.decoded) {
        const red = png.near([255, 0, 0]), blue = png.near([0, 0, 255]);
        ctx.note('share of red and blue pixels', { red, blue });
        // the dot is π·20² of 9,600 px ≈ 13 %; the rounded corners take a little red
        ctx.check('Figma rendered it: mostly red, with the blue dot', red > 0.7 && blue > 0.08 && blue < 0.2, { red, blue });
      } else ctx.check('the PNG is 8-bit RGB(A) so it can be read here', false, png);
    }

    const w = await ctx.call('verify_visual', { nodeId: id, expected: { width: 999, cornerRadius: 8 } }, { note: 'verify_visual, one expected value wrong' });
    const wf = w.json?.fields ?? [];
    ctx.check('a wrong expectation is named with its actual value', wf.find((f) => f.field === 'width')?.match === false && wf.find((f) => f.field === 'width')?.actual === 120 && wf.find((f) => f.field === 'cornerRadius')?.match === true, wf);
    ctx.check('and the image still comes back', !!imageOf(w)?.data);
  } finally {
    await ctx.call('edit_structure', { operation: 'delete', nodeIds: [id] }, { note: 'cleanup' });
  }
}
