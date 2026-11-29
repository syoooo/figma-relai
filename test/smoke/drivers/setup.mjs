// Fixtures for 80-110: a page the designer fences off, a text node on it and one on the
// page the session works on, and the panel's base settings (checklist "0.8.1 additions").
import { setCodeExec, setDial, setGuard, setScopeLock } from '../lib/designer.mjs';

export const meta = { title: 'setup: fenced page, text fixtures, panel at RISK with code on', needs: ['designer: fence one page, set the dial'] };

export default async function (ctx) {
  const r = await ctx.script(
    `const home = figma.currentPage;
     let p = figma.root.children.find((x) => x.name === "relai-smoke-fenced");
     if (!p) { p = figma.createPage(); p.name = "relai-smoke-fenced"; }
     await p.loadAsync();
     await figma.loadFontAsync({ family: "Inter", style: "Regular" });
     let t = p.children.find((n) => n.name === "relai-smoke-fenced-text");
     if (!t) { t = figma.createText(); t.name = "relai-smoke-fenced-text"; t.characters = "relai-smoke fenced"; p.appendChild(t); }
     let h = home.children.find((n) => n.name === "relai-smoke-home-text");
     if (!h) { h = figma.createText(); h.name = "relai-smoke-home-text"; h.characters = "relai-smoke home"; h.x = 42000; home.appendChild(h); }
     return { homePageId: home.id, homePageName: home.name, fencedPageId: p.id, fencedTextId: t.id, homeTextId: h.id };`,
    { note: 'make fixtures' }
  );
  const fx = r.json?.result;
  ctx.check('fixtures made', fx?.fencedPageId && fx?.homeTextId, r.text.slice(0, 300));
  if (!fx?.fencedPageId) return;
  ctx.saveFx(fx);
  const conv = await ctx.call('manage_conventions', { action: 'get' }, { note: 'back up the file law' });
  ctx.saveFx({ lawBackup: conv.text });

  await ctx.pause(
    `In the panel: mark the page "relai-smoke-fenced" as a no-go page (保護ページ). Settings: 確認レベル RISK, コード実行を許可 ON, 編集範囲を限定 OFF. Stay on the page "${fx.homePageName}". Then go.`,
    async (host) => {
      await setGuard(host, 'relai-smoke-fenced', true);
      await setDial(host, 'risk');
      await setCodeExec(host, true);
      await setScopeLock(host, false);
    }
  );
  const g = await ctx.guards();
  ctx.check('the fenced page is guarded', g.text.includes(fx.fencedPageId), g.text.slice(0, 300));
  const cur = await ctx.script('return figma.currentPage.id;', { note: 'current page' });
  ctx.check('current page is not the fenced one', cur.text.includes(fx.homePageId), cur.text.slice(0, 120));
}
