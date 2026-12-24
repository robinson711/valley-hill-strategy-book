// Backup, import, tees, storage status and help.
import { uid, showTime, localDate, blankData, APP } from './model.js';
import { exportJson, exportCsv, csvTemplate, parseJson, parseCsv, applySetup } from './io.js';
import { h, field, ask, toast, shareFile, pickFile } from './ui.js';

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export async function backup(app) {
  const done = await shareFile(`valley-hill-backup-${localDate()}.json`, exportJson(app.data), 'application/json');
  if (done) { app.data.settings.lastBackupAt = new Date().toISOString(); await app.saveNow(); toast('Backup created. Check that it is in Files.'); app.render(); }
}
export function moreView(app) {
  const { data } = app, s = data.settings;
  const importJson = async () => {
    const text = await pickFile('.json,application/json'); if (text === null) return;
    try {
      const f = parseJson(text);
      if (f.kind === 'setup') {
        const next = applySetup(data, f.setup), n = next.holes.filter(x => x.par !== null).length;
        if (!await ask({ title: 'Import this setup file?', body: [`Adds course details for ${n} holes and ${plural(next.clubs.filter(c => c.active).length, 'club')}.`, 'Your rounds and written plans stay.'], yes: 'Import' })) return;
        await app.replace(next);
      } else {
        if (!await ask({ title: 'Restore this backup?', body: [`The file has ${plural(f.data.rounds.length, 'round')}${f.exportedAt ? ` and was made ${showTime(f.exportedAt)}` : ''}.`, `It replaces everything here, including ${plural(data.rounds.length, 'round')}. You can undo the last import.`], yes: 'Restore', danger: true })) return;
        await app.replace(f.data);
      }
      toast('Import complete.'); app.render();
    } catch (e) { await ask({ title: 'Nothing was imported', body: e.message, yes: 'OK', no: null }); }
  };
  const importCsv = async () => {
    const text = await pickFile('.csv,text/csv'); if (text === null) return;
    try {
      const rounds = parseCsv(text, data), ids = new Set(data.rounds.map(r => r.id)), fresh = rounds.filter(r => !ids.has(r.id)), dup = rounds.length - fresh.length;
      if (!fresh.length) { await ask({ title: 'Nothing new to import', body: 'Every round in this file is already saved.', yes: 'OK', no: null }); return; }
      if (!await ask({ title: `Add ${plural(fresh.length, 'round')}?`, body: dup ? `${plural(dup, 'round')} already saved will be skipped.` : 'Your saved rounds stay.', yes: 'Add' })) return;
      const next = structuredClone(data); next.rounds.push(...fresh); await app.replace(next); toast('Rounds added.'); app.render();
    } catch (e) { await ask({ title: 'Nothing was imported', body: e.message, yes: 'OK', no: null }); }
  };
  const tee = t => h('div', { class: 'carry' }, h('input', { value: t.name, maxlength: 40, 'aria-label': 'Tee name', onchange: e => { const v = e.target.value.trim(); if (!v || data.tees.some(o => o !== t && o.name.toLowerCase() === v.toLowerCase())) { toast('Each tee needs its own name.'); e.target.value = t.name; return; } t.name = v; app.save(); } }),
    data.tees.length > 1 && h('button', { class: 'quiet', onclick: async () => {
      if (data.rounds.concat(data.draft ?? []).some(r => r.tee === t.id)) { toast('Saved rounds use this tee, so it stays.'); return; }
      if (!await ask({ title: `Remove ${t.name}?`, body: 'Its yardages and carries are deleted.', yes: 'Remove', danger: true })) return;
      data.tees.splice(data.tees.indexOf(t), 1); for (const x of data.holes) { delete x.yards[t.id]; x.plan.carries = x.plan.carries.filter(c => c.tee !== t.id); } if (s.tee === t.id) s.tee = data.tees[0].id; app.save(); app.render();
    } }, 'Remove'));
  const goal = (v, on) => h('input', { type: 'text', inputmode: 'decimal', value: v ?? '', onchange: e => { const n = e.target.value.trim() === '' ? null : Number(e.target.value); if (n !== null && !(n >= -10 && n <= 54)) { toast('Enter a number from -10 to 54.'); e.target.value = v ?? ''; return; } on(n); app.save(); } });
  const status = h('p', { class: 'muted' }, 'Checking storage…');
  navigator.storage?.persisted?.().then(p => { status.textContent = p ? 'This phone has agreed to keep your data.' : 'The browser has not promised to keep your data. Back up often.'; }) ?? (status.textContent = 'Storage status is not available.');
  return h('div', {}, h('h1', {}, 'More'),
    h('h2', {}, 'Backup'), h('p', { class: 'muted' }, s.lastBackupAt ? `Last backup ${showTime(s.lastBackupAt)}.` : 'No backup yet.'), h('button', { class: 'primary big', onclick: () => backup(app) }, 'Back up now'),
    h('div', { class: 'row' }, h('button', { onclick: importJson }, 'Import file'), app.canUndoImport && h('button', { onclick: async () => { if (await ask({ title: 'Undo the last import?', body: 'This puts back everything as it was just before that import. Anything added since is lost.', yes: 'Undo import', danger: true })) { await app.undoImport(); toast('Import undone.'); app.render(); } } }, 'Undo last import')), status,
    h('h2', {}, 'CSV'), h('p', { class: 'muted' }, 'One row per hole, for analysis in Claude or adding older rounds.'),
    h('div', { class: 'row' }, h('button', { disabled: !data.rounds.length, onclick: () => shareFile(`valley-hill-rounds-${localDate()}.csv`, exportCsv(data), 'text/csv') }, 'Export CSV'), h('button', { onclick: () => shareFile('valley-hill-template.csv', csvTemplate(data), 'text/csv') }, 'Blank template'), h('button', { onclick: importCsv }, 'Import CSV')),
    h('h2', {}, 'Print'), h('a', { class: 'button', href: '#/print' }, 'Pocket version'),
    h('h2', {}, 'Scorecard and tees'), h('a', { class: 'button', href: '#/card' }, 'Edit scorecard'), h('div', {}, data.tees.map(tee)), h('button', { onclick: () => { let n = data.tees.length + 1; while (data.tees.some(t => t.name === `Tee ${n}`)) n++; data.tees.push({ id: 't' + uid(), name: `Tee ${n}` }); app.save(); app.render(); } }, 'Add a tee'),
    h('h2', {}, 'Goals'), h('div', { class: 'three' }, field('Index', goal(s.index, v => { s.index = v; })), field('First goal', goal(s.goals[0], v => { s.goals = v === null ? [] : [v, ...s.goals.slice(1)]; })), field('Next goal', goal(s.goals[1], v => { if (s.goals.length) s.goals = v === null ? [s.goals[0]] : [s.goals[0], v]; }))),
    h('h2', {}, 'Rules of Golf'), h('p', {}, 'Rule 4.3a allows notes and club choices prepared before the round. It does not allow a device to suggest a club or line from where your ball lies, measure slope, or analyze the current round. Tournament mode does none of those. Use it for competition and any round where those limits matter. The phone’s other apps still can, so do not use them that way. Always confirm the event’s phone policy.'));
}
