// Iron Azi as an app on a Mac or Windows computer. Claude's desktop app can install this page with a window and an icon of its own:
// in that window this sets the icon, the size and the menus; anywhere else it offers the button that installs it.
import { toast } from './ui.js';

const WINDOW = { width: 1200, height: 860, minWidth: 380, minHeight: 600, backgroundColor: '#131517' }; // other options than last time would rebuild the window and reload the page
const quiet = e => console.info('desktop:', e?.message || e);
const within = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms, null))]);
const dataUrl = async url => { const b = await (await fetch(url)).blob(); return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); }); };

function dress(d, app, log) {
  dataUrl('media/ui/icon-mac.png').then(u => d.app.dock.setIcon(u)).catch(quiet);
  d.window.setOptions(WINDOW).catch(quiet);
  const go = (label, page, key) => ({ label, accelerator: `CmdOrCtrl+${key}`, click: () => { if (app.S.ready) app.go(page); } });
  d.Menu.setApplicationMenu([
    { role: 'editMenu' },
    { label: 'Log', submenu: [{ label: 'Food or Activity…', accelerator: 'CmdOrCtrl+N', click: () => { if (app.S.ready) log(); } }] },
    { label: 'Go', submenu: [go('Today', 'today', 1), go('Food', 'food', 2), go('Train', 'train', 3), go('Progress', 'progress', 4), { type: 'separator' }, go('Your Coach', 'coach', 5), go('Your Profile', 'me', 6)] },
  ]).catch(quiet);
}

export async function desktop(app, log) {
  const d = await within(window.claude.use('desktop').catch(() => null), 20000); if (!d) return;
  if (d.window) return dress(d, app, log);
  const inst = d.install; let state = await inst?.state().catch(() => null); if (state !== 'available' && state !== 'installed') return;
  app.install = {
    get state() { return state; },
    /** Straight from a click: Claude asks before it installs anything. */
    async go() {
      const r = await (state === 'installed' ? inst.open?.() : inst.request()).catch(e => { quiet(e); return 'failed'; });
      if (r === 'installed') { state = r; toast('Installing. You’ll find Iron Azi with your other apps.'); } else if (r === 'failed' || r === 'unavailable') toast('That didn’t work here. Use “Install as app” in the menu next to the title.');
      app.redraw();
    },
  };
  app.redraw();
}
