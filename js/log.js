// Post-round score entry and the list of saved rounds.
import { NINES, FAIRWAY, APPROACH, nineName, newRound, holeMap, localDate, showDate, showTime, toPar, isoDate } from './model.js';
import { roundSummary } from './analysis.js';
import { h, field, chips, ask, toast, needs } from './ui.js';

const sumText = s => s.over === null ? `${s.score}` : `${s.score} (${toPar(s.over)})`;
export function logView(app) {
  const { data } = app, d = data.draft, rounds = [...data.rounds].sort((a, b) => b.date.localeCompare(a.date) || (b.savedAt ?? '').localeCompare(a.savedAt ?? ''));
  return h('div', {}, h('h1', {}, 'Rounds'), app.banner(),
    d ? h('div', { class: 'card' }, h('strong', {}, `Unfinished: ${showDate(d.date)}`), h('p', {}, `${d.holes.filter(e => e.score !== null).length} of 18 holes entered.`),
      h('div', { class: 'row' }, h('a', { class: 'button primary', href: `#/entry/${Math.max(0, d.holes.findIndex(e => e.score === null))}` }, 'Continue'),
        h('button', { onclick: async () => { if (await ask({ title: 'Discard this entry?', body: data.rounds.some(r => r.id === d.id) ? 'The saved round stays as it was.' : 'The scores you entered will be deleted.', yes: 'Discard', danger: true })) { data.draft = null; app.save(); app.render(); } } }, 'Discard')))
      : h('a', { class: 'button primary big', href: '#/new' }, 'Enter a round'),
    rounds.length ? h('ul', { class: 'list' }, rounds.map(r => { const s = roundSummary(data, r); return h('li', {}, h('a', { href: `#/saved/${r.id}` }, h('span', { class: 'what' }, h('strong', {}, showDate(r.date)), h('span', {}, r.nines.map(nineName).join(' + '))), h('span', { class: 'nums' }, h('strong', {}, sumText(s)), h('span', {}, s.played === 18 ? '18 holes' : `${s.played} holes`)))); }))
      : h('p', { class: 'muted' }, 'No rounds saved yet.'));
}
export function newView(app) {
  const { data } = app, s = data.settings; let date = localDate(), nines = [...s.nines], tee = s.tee;
  if (data.draft) { app.go('#/log'); return h('div'); }
  const nine = i => h('select', { value: nines[i], onchange: e => { nines[i] = e.target.value; } }, NINES.map(n => h('option', { value: n.id }, n.name)));
  return h('div', {}, h('a', { class: 'back', href: '#/log' }, 'Rounds'), h('h1', {}, 'Enter a round'), h('p', { class: 'muted' }, 'For a round you already finished.'),
    field('Date played', h('input', { type: 'date', value: date, max: localDate(), onchange: e => { date = e.target.value; } })), h('div', { class: 'two' }, field('First nine', nine(0)), field('Second nine', nine(1))),
    field('Tee', h('select', { value: tee, onchange: e => { tee = e.target.value; } }, data.tees.map(t => h('option', { value: t.id }, t.name)))),
    h('button', { class: 'primary big', onclick: () => { try { isoDate(date); } catch { toast('Choose the date you played.'); return; } data.draft = newRound(data, { date, nines, tee }); app.save(); app.go('#/entry/0'); } }, 'Start with hole 1'));
}
export function entryView(app, posText) {
  const { data } = app, d = data.draft, pos = Number(posText);
  if (!d || !d.holes[pos]) { app.go('#/log'); return h('div'); }
  const e = d.holes[pos], x = holeMap(data).get(e.holeId), par = x.par ?? e.par; e.par = par;
  const clubs = data.clubs.filter(c => c.id !== 'pt' && (c.active || c.id === e.teeClub || c.id === e.approachClub)).map(c => [c.id, c.short]);
  const set = (k, blank = '') => v => { e[k] = v ?? blank; app.save(); };
  const tee = chips(par === 3 ? 'Club' : 'Tee club', clubs, e.teeClub, set('teeClub'), 'c5');
  const pen = chips('Penalties', [0, 1, 2, 3].map(n => [n, String(n)]), e.penalties, set('penalties', null), 'c4');
  const high = h('select', { 'aria-label': 'Score above 12', value: e.score > 12 ? String(e.score) : '', onchange: ev => { score.set(null); pick(ev.target.value ? Number(ev.target.value) : null); } }, h('option', { value: '' }, '12 or less'), Array.from({ length: 8 }, (_, i) => h('option', { value: String(i + 13) }, String(i + 13))));
  const pick = v => {
    const first = e.score === null && v !== null; e.score = v; if (v !== null && v <= 12) high.value = '';
    // Fill the likely answers in plain sight; one tap changes them.
    if (first) { const planned = data.clubs.find(c => c.name === x.plan.teeClub); if (!e.teeClub && planned) { e.teeClub = planned.id; tee.set(planned.id); } if (e.penalties === null) { e.penalties = 0; pen.set(0); } }
    app.save();
  };
  const score = chips('Score', Array.from({ length: 12 }, (_, i) => [i + 1, String(i + 1)]), e.score, pick, 'c6');
  return h('div', { class: 'entry' }, h('div', { class: 'split' }, h('a', { class: 'back', href: '#/log' }, 'Save for later'), h('a', { class: 'back', href: `#/play/${pos}` }, 'Hole plan'), h('span', { class: 'muted' }, `${pos + 1} of 18`)),
    h('h1', {}, `Hole ${pos + 1}`, h('small', {}, ` ${nineName(x.nine)} ${x.number}, par `, needs(par))),
    score, tee,
    par !== 3 && chips('Fairway', FAIRWAY, e.fairway, set('fairway'), 'c4'), par !== 3 && chips('Approach club', clubs, e.approachClub, set('approachClub'), 'c5'),
    chips(par === 3 ? 'Tee shot result' : 'Approach result', APPROACH, e.approachMiss, set('approachMiss'), 'c5'),
    chips('Putts', [0, 1, 2, 3, 4, 5].map(n => [n, String(n)]), e.putts, set('putts', null), 'c6'), pen,
    field('Note', h('input', { value: e.note, maxlength: 1000, placeholder: 'Optional', oninput: ev => { e.note = ev.target.value; app.save(); } })), field('Score above 12', high),
    h('div', { class: 'row stick' }, pos > 0 && h('a', { class: 'button', href: `#/entry/${pos - 1}` }, 'Back'), h('a', { class: 'button primary', href: pos < 17 ? `#/entry/${pos + 1}` : '#/finish' }, pos < 17 ? 'Next hole' : 'Check round')));
}
const scoreTable = (data, r, link) => h('div', { class: 'scores' }, r.holes.map((e, i) => h(link ? 'a' : 'div', link ? { href: `#/entry/${i}` } : {}, h('span', {}, String(i + 1)), h('strong', {}, e.score === null ? '–' : String(e.score)))));
export function finishView(app) {
  const { data } = app, d = data.draft; if (!d) { app.go('#/log'); return h('div'); }
  const s = roundSummary(data, d), blank = d.holes.flatMap((e, i) => e.score === null ? [i + 1] : []);
  return h('div', {}, h('a', { class: 'back', href: '#/entry/17' }, 'Hole 18'), h('h1', {}, 'Check round'), h('p', { class: 'lead' }, `${showDate(d.date)}, ${sumText(s)}`), h('p', { class: 'muted' }, 'Tap a hole to fix it.'), scoreTable(data, d, true),
    blank.length > 0 && h('p', { class: 'notice' }, `No score for ${blank.length === 1 ? 'hole' : 'holes'} ${blank.join(', ')}. You can still save.`),
    field('Round note', h('textarea', { rows: 3, value: d.note, maxlength: 2000, oninput: e => { d.note = e.target.value; app.save(); } })),
    h('button', { class: 'primary big', disabled: !s.played, onclick: async () => {
      const r = { ...structuredClone(d), savedAt: new Date().toISOString() }, i = data.rounds.findIndex(k => k.id === r.id);
      if (i < 0) data.rounds.push(r); else data.rounds[i] = r;
      data.draft = null; await app.saveNow(); toast('Round saved.'); app.go('#/review');
    } }, 'Save round'));
}
export function savedView(app, id) {
  const { data } = app, r = data.rounds.find(k => k.id === id); if (!r) return h('p', {}, 'Round not found.');
  const s = roundSummary(data, r), club = c => data.clubs.find(k => k.id === c)?.short, notes = r.holes.flatMap((e, i) => e.note ? [[i + 1, e.note]] : []);
  return h('div', {}, h('a', { class: 'back', href: '#/log' }, 'Rounds'), h('h1', {}, showDate(r.date)), h('p', { class: 'lead' }, `${sumText(s)}, ${r.nines.map(nineName).join(' + ')}`),
    h('p', { class: 'muted' }, `${s.puttsKnown ? `${s.putts} putts, ` : ''}${s.penalties} penalties.${r.savedAt ? ` Saved ${showTime(r.savedAt)}.` : ''}`),
    h('div', { class: 'scroll' }, h('table', { class: 'detail' }, h('thead', {}, h('tr', {}, ['Hole', 'Par', 'Score', 'Tee', 'Fairway', 'App.', 'Result', 'Putts', 'Pen.'].map(t => h('th', {}, t)))), h('tbody', {}, r.holes.map((e, i) => h('tr', {}, [i + 1, e.par ?? '–', e.score ?? '–', club(e.teeClub) ?? '–', e.fairway || '–', club(e.approachClub) ?? '–', e.approachMiss || '–', e.putts ?? '–', e.penalties ?? '–'].map(v => h('td', {}, String(v)))))))),
    r.note && h('p', {}, r.note), notes.map(([n, t]) => h('p', {}, h('strong', {}, `Hole ${n}: `), t)),
    h('div', { class: 'row' }, h('button', { onclick: async () => { if (data.draft && !await ask({ title: 'Replace the unfinished entry?', body: 'You have a round in progress. Editing this one discards it.', yes: 'Replace', danger: true })) return; data.draft = structuredClone(r); app.save(); app.go('#/finish'); } }, 'Edit'),
      h('button', { class: 'danger', onclick: async () => { if (!await ask({ title: 'Delete this round?', body: `${showDate(r.date)}, ${sumText(s)}. Only a backup can bring it back.`, yes: 'Delete round', danger: true })) return; data.rounds = data.rounds.filter(k => k !== r); await app.saveNow(); toast('Round deleted.'); app.go('#/log'); } }, 'Delete')));
}
