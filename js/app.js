import { blankData, cleanData, backupDue } from './model.js';
import * as db from './db.js';
import { applyCourse } from './course.js';
import * as review from './analysis.js';
import { h, toast, ask } from './ui.js';
import * as book from './book.js';
import * as log from './log.js';
import { reviewView } from './review.js';
import { moreView, backup } from './more.js';
import { startView, roundView } from './round.js';
import { startNormal, playView } from './play.js';

const main = document.getElementById('main'), tabs = document.getElementById('tabs');
let timer = null, chain = Promise.resolve(), updated = false;
// A new version takes over by reloading. It waits while a round, score entry or edit is open.
const busy = () => !!app.round || !!document.querySelector('dialog') || /^#\/(play|entry|finish|edit|sketch|card|clubs|new|start)/.test(location.hash);
const useUpdate = async () => { if (!updated || busy()) return; updated = false; await app.flush(); location.reload(); };
const failed = e => { console.error(e); main.prepend(h('p', { class: 'notice bad', role: 'alert' }, 'Your last change was not saved. Back up now from More, then reopen the app.')); };
const app = {
  data: null, round: null, canUndoImport: false, review,
  // Writes run one at a time, in order, shortly after each change.
  save() { clearTimeout(timer); timer = setTimeout(() => app.flush(), 200); },
  flush() { if (timer === null) return chain; clearTimeout(timer); timer = null; return chain = chain.then(() => db.saveBook(app.data)).catch(failed); },
  saveNow() { clearTimeout(timer); timer = null; return chain = chain.then(() => db.saveAll(app.data)).catch(failed); },
  async replace(next) { const clean = cleanData(next); applyCourse(clean); await app.flush(); await db.saveAll(clean, { beforeImport: app.data }); app.data = clean; app.canUndoImport = true; },
  async undoImport() { const old = await db.get('beforeImport'); if (!old) return; await app.flush(); await db.saveAll(old, { beforeImport: null }); app.data = old; app.canUndoImport = false; },
  async setRound(r) { await app.flush(); app.round = r; await db.put('activeRound', r); if (r) location.replace('#/round'); app.render(); },
  saveRoundPos() { db.put('activeRound', app.round).catch(failed); },
  startNormal() { startNormal(app); },
  go(hash) { if (location.hash === hash) app.render(); else location.hash = hash; },
  banner() {
    if (backupDue(app.data)) return h('div', { class: 'notice' }, app.data.settings.lastBackupAt ? 'Your last backup is over 30 days old. ' : 'You have not made a backup yet. ', h('button', { onclick: () => backup(app) }, 'Back up now'));
    return null;
  },
  render() {
    // While tournament mode is active, every address leads to round mode.
    const [, name = '', arg] = location.hash.split('/'), locked = !!app.round;
    const views = { '': book.homeView, hole: book.holeView, edit: book.editView, sketch: book.sketchView, card: book.cardView, clubs: book.clubsView, print: book.printView, start: startView, play: playView, log: log.logView, new: log.newView, entry: log.entryView, finish: log.finishView, saved: log.savedView, review: reviewView, more: moreView };
    const playing = locked || name === 'play';
    tabs.hidden = playing; document.body.classList.toggle('in-round', playing);
    const view = locked ? roundView : (views[name] ?? book.homeView);
    main.replaceChildren(view(app, arg));
    const tab = { hole: '', edit: '', sketch: '', start: '', card: 'more', print: 'more', new: 'log', entry: 'log', finish: 'log', saved: 'log' }[name] ?? name;
    for (const a of tabs.querySelectorAll('a')) a.toggleAttribute('aria-current', a.getAttribute('href') === `#/${tab}`);
  },
};
addEventListener('hashchange', () => { app.flush(); app.render(); scrollTo(0, 0); useUpdate(); });
addEventListener('pagehide', () => app.flush());
document.addEventListener('visibilitychange', () => { if (document.hidden) app.flush(); });

async function start() {
  const [saved, rounds, active, before] = await Promise.all([db.get('book'), db.allRounds(), db.get('activeRound'), db.get('beforeImport')]);
  app.data = saved ? { ...saved, rounds } : blankData();
  if (applyCourse(app.data) || !saved) await db.saveAll(app.data);
  app.round = active ?? null; app.canUndoImport = !!before;
  app.render(); document.body.dataset.ready = 'yes';
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator) {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { updated = true; useUpdate(); } });
    const reg = await navigator.serviceWorker.register('sw.js');
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }
}
start().catch(e => { console.error(e); if (!app.data) main.replaceChildren(h('h1', {}, 'The app could not open its storage'), h('p', {}, 'Close it and open it again. If you are using Private Browsing, switch to a normal tab.')); });
