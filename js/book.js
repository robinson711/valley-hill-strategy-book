// Course list, hole pages, hole editing, clubs and the printable version.
import { NINES, PLAN_FIELDS, MISSES, nineName, playingHoles, blankClub, uid, toPar } from './model.js';
import { h, needs, field, ask, toast } from './ui.js';
import { draw, editor, starter } from './diagram.js';

export function homeView(app) {
  const { data } = app, s = data.settings;
  const set = (k, v) => { s[k] = v; app.save(); app.render(); };
  const nineSel = i => h('select', { 'aria-label': i ? 'Second nine' : 'First nine', value: s.nines[i], onchange: e => set('nines', s.nines.map((n, k) => k === i ? e.target.value : n)) }, NINES.map(n => h('option', { value: n.id }, n.name)));
  const list = playingHoles(data, s.nines), third = NINES.filter(n => !s.nines.includes(n.id));
  const row = (x, n) => h('li', {}, h('a', { href: `#/hole/${x.id}` }, h('span', { class: 'num' }, String(n)),
    h('span', { class: 'what' }, h('strong', {}, x.plan.teeClub || 'No tee club yet'), h('span', {}, x.plan.target.split('\n')[0] || 'No target yet')),
    h('span', { class: 'nums' }, h('span', {}, 'Par ', needs(x.par)), h('span', {}, needs(x.yards[s.tee], ' yds')))));
  const total = k => k.every(v => v != null) ? k.reduce((a, b) => a + b, 0) : null;
  const nine = (id, off, title) => { const hs = data.holes.filter(x => x.nine === id); return h('section', {}, h('div', { class: 'split' }, h('h2', {}, title ?? nineName(id)), h('span', { class: 'muted' }, 'Par ', needs(total(hs.map(x => x.par))), ' · ', needs(total(hs.map(x => x.yards[s.tee])), ' yds'))), h('ol', { class: 'holes' }, hs.map((x, i) => row(x, off + i + 1)))); };
  const missing = data.holes.filter(x => x.par === null || x.handicap === null || !x.yards[s.tee]).length;
  return h('div', {}, h('h1', {}, 'Valley Hill'), app.banner(),
    h('div', { class: 'picker' }, nineSel(0), nineSel(1), h('select', { 'aria-label': 'Tee', value: s.tee, onchange: e => set('tee', e.target.value) }, data.tees.map(t => h('option', { value: t.id }, t.name)))),
    h('a', { class: 'button primary big', href: '#/start' }, 'Start a round'),
    missing > 0 && h('p', { class: 'notice' }, `${missing} of 27 holes still need par, yardage or handicap. `, h('a', { href: '#/card' }, 'Fill in the scorecard')),
    nine(s.nines[0], 0), nine(s.nines[1], 9), third.map(n => nine(n.id, 0, `${n.name} (not in today’s 18)`)));
}
export function holeView(app, id) {
  const { data } = app, x = data.holes.find(k => k.id === id), s = data.settings;
  if (!x) return h('p', {}, 'Hole not found.');
  const tee = data.tees.find(t => t.id === s.tee), carries = x.plan.carries.filter(c => !c.tee || c.tee === tee.id);
  const i = data.holes.indexOf(x), link = (k, text) => data.holes[k] ? h('a', { class: 'button', href: `#/hole/${data.holes[k].id}` }, text) : h('span');
  const past = app.review.byHole(data).find(b => b.hole === x), club = data.clubs.find(c => c.name === x.plan.teeClub);
  return h('div', {}, h('a', { class: 'back', href: '#/' }, 'All holes'), h('h1', {}, `${nineName(x.nine)} ${x.number}`),
    h('dl', { class: 'facts' }, [['Par', needs(x.par)], [tee.name, needs(x.yards[tee.id], ' yds')], ['Handicap', needs(x.handicap)]].map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))),
    h('div', { class: 'row' }, h('a', { class: 'button primary', href: `#/edit/${id}` }, 'Edit plan'), h('a', { class: 'button', href: `#/sketch/${id}` }, x.diagram.length ? 'Edit sketch' : 'Draw sketch')),
    h('dl', { class: 'plan' }, PLAN_FIELDS.map(([k, n]) => h('div', {}, h('dt', {}, n), h('dd', {}, needs(x.plan[k]), k === 'teeClub' && club && h('span', { class: 'muted' }, club.carry !== null ? ` carries ${club.carry}` : club.total !== null ? ` ${club.total} total, carry needs entry` : '')))),
      h('div', {}, h('dt', {}, 'Carries'), h('dd', {}, carries.length ? carries.map(c => h('div', { class: 'split' }, h('span', {}, c.label), h('strong', {}, needs(c.yards, ' yds')))) : needs(null)))),
    x.diagram.length ? h('figure', {}, draw(x.diagram), h('figcaption', {}, 'My sketch. Not to scale.')) : h('p', { class: 'muted' }, 'Hole sketch: ', needs(null)),
    past && h('p', { class: 'muted' }, `Played ${past.times} ${past.times === 1 ? 'time' : 'times'}${past.avgOver !== null ? `, average ${toPar(+past.avgOver.toFixed(1))}` : ''}.`),
    h('div', { class: 'row' }, link(i - 1, 'Previous'), link(i + 1, 'Next hole')));
}
const numInput = (value, min, max, onset, label) => h('input', { type: 'number', inputmode: 'numeric', min, max, value: value ?? '', placeholder: 'needs entry', 'aria-label': label, onchange: e => {
  const v = e.target.value.trim(), n = Number(v);
  if (v !== '' && (!Number.isInteger(n) || n < min || n > max)) { toast(`Enter a whole number from ${min} to ${max}.`); e.target.value = value ?? ''; return; }
  value = v === '' ? null : n; onset(value);
} });
export function editView(app, id) {
  const { data } = app, x = data.holes.find(k => k.id === id), tee = data.settings.tee, teeName = data.tees.find(t => t.id === tee).name;
  if (!x) return h('p', {}, 'Hole not found.');
  const p = x.plan, tips = { target: 'What you aim at from the tee', preferredMiss: 'Where a miss still leaves a shot', avoid: 'Trouble to take out of play', layup: 'Example: 100 yards out, at the 150 stake', greenNotes: 'Example: front pins play short. Stay below the hole.' };
  const names = data.clubs.filter(c => c.active && c.id !== 'pt').map(c => c.name);
  const carries = h('div', {}), paintCarries = () => carries.replaceChildren(...p.carries.map((c, i) => h('div', { class: 'carry' },
    h('input', { value: c.label, placeholder: 'Point, such as front bunker', 'aria-label': 'Carry point', oninput: e => { c.label = e.target.value; app.save(); } }),
    numInput(c.yards, 0, 700, v => { c.yards = v; app.save(); }, 'Carry yards'),
    h('select', { 'aria-label': 'Tee for this carry', value: c.tee, onchange: e => { c.tee = e.target.value; app.save(); } }, h('option', { value: '' }, 'All tees'), data.tees.map(t => h('option', { value: t.id }, t.name))),
    h('button', { class: 'quiet', onclick: () => { p.carries.splice(i, 1); app.save(); paintCarries(); } }, 'Remove'))));
  paintCarries();
  return h('div', {}, h('a', { class: 'back', href: `#/hole/${id}` }, 'Done'), h('h1', {}, `Edit ${nineName(x.nine)} ${x.number}`), h('p', { class: 'muted' }, 'Changes save as you type.'),
    h('div', { class: 'three' }, field('Par', numInput(x.par, 3, 6, v => { x.par = v; app.save(); })), field(`${teeName} yards`, numInput(x.yards[tee], 30, 800, v => { if (v === null) delete x.yards[tee]; else x.yards[tee] = v; app.save(); })), field('Handicap', numInput(x.handicap, 1, 27, v => { x.handicap = v; app.save(); }))),
    PLAN_FIELDS.map(([k, n]) => k === 'teeClub'
      ? field(n, h('select', { value: p.teeClub, onchange: e => { p.teeClub = e.target.value; app.save(); } }, h('option', { value: '' }, 'Needs entry'), [...new Set([...names, ...(p.teeClub ? [p.teeClub] : [])])].map(c => h('option', { value: c }, c))))
      : field(n, h('textarea', { rows: k === 'layup' ? 1 : 2, placeholder: tips[k], maxlength: 2000, value: p[k], oninput: e => { p[k] = e.target.value; app.save(); } }))),
    h('h2', {}, 'Carry distances'), carries, h('button', { onclick: () => { p.carries.push({ label: '', yards: null, tee: '' }); app.save(); paintCarries(); } }, 'Add a carry'),
    h('a', { class: 'button primary big', href: `#/hole/${id}` }, 'Done'));
}
export function sketchView(app, id) {
  const x = app.data.holes.find(k => k.id === id);
  if (!x) return h('p', {}, 'Hole not found.');
  if (!x.diagram.length) return h('div', {}, h('a', { class: 'back', href: `#/hole/${id}` }, 'Back'), h('h1', {}, `Sketch ${nineName(x.nine)} ${x.number}`),
    h('p', {}, 'Start with a straight placeholder, then drag the tee, fairway and green to match the hole.'), h('button', { class: 'primary big', onclick: () => { x.diagram = starter(); app.save(); app.render(); } }, 'Start sketch'));
  return h('div', {}, h('a', { class: 'back', href: `#/hole/${id}` }, 'Done'), h('h1', {}, `Sketch ${nineName(x.nine)} ${x.number}`), editor(x, app.save));
}
export function cardView(app) {
  const { data } = app, tee = data.settings.tee;
  return h('div', {}, h('a', { class: 'back', href: '#/' }, 'Done'), h('h1', {}, 'Scorecard'), h('p', { class: 'muted' }, `Copy these from your scorecard. Yardages are for ${data.tees.find(t => t.id === tee).name}.`),
    NINES.map(n => h('section', {}, h('h2', {}, n.name), h('table', { class: 'card-table' }, h('thead', {}, h('tr', {}, ['Hole', 'Par', 'Yards', 'Hcp'].map(t => h('th', {}, t)))), h('tbody', {}, data.holes.filter(x => x.nine === n.id).map(x => h('tr', {}, h('th', {}, String(x.number)),
      h('td', {}, numInput(x.par, 3, 6, v => { x.par = v; app.save(); }, `${n.name} ${x.number} par`)), h('td', {}, numInput(x.yards[tee], 30, 800, v => { if (v === null) delete x.yards[tee]; else x.yards[tee] = v; app.save(); }, `${n.name} ${x.number} yards`)),
      h('td', {}, numInput(x.handicap, 1, 27, v => { x.handicap = v; app.save(); }, `${n.name} ${x.number} handicap`)))))))));
}
export function clubsView(app) {
  const { data } = app;
  const used = c => data.rounds.concat(data.draft ?? []).some(r => r.holes.some(e => e.teeClub === c.id || e.approachClub === c.id));
  const card = c => { const title = h('strong', {}, c.name); return h('details', { class: 'card club' }, h('summary', {}, title, h('span', {}, c.id === 'pt' ? '' : c.carry !== null ? `${c.carry} carry` : [c.total !== null && `${c.total} total, `, 'carry ', needs(null)])),
    field('Name', h('input', { value: c.name, maxlength: 60, onchange: e => { const v = e.target.value.trim(); if (!v || data.clubs.some(o => o !== c && o.name.toLowerCase() === v.toLowerCase())) { toast(v ? 'Another club has that name.' : 'A club needs a name.'); e.target.value = c.name; return; } for (const x of data.holes) if (x.plan.teeClub === c.name) x.plan.teeClub = v; c.name = v; title.textContent = v; app.save(); } })),
    c.id !== 'pt' && h('div', { class: 'three' }, field('Carry', numInput(c.carry, 0, 400, v => { c.carry = v; app.save(); })), field('Total', numInput(c.total, 0, 450, v => { c.total = v; app.save(); })), field('Short name', h('input', { value: c.short, maxlength: 8, onchange: e => { c.short = e.target.value.trim() || c.name.slice(0, 5); app.save(); } }))),
    c.low !== null && c.high !== null && h('p', { class: 'muted' }, `Garmin range ${c.low} to ${c.high} yards${c.shots ? `, ${c.shots} shots` : ''}`),
    c.id !== 'pt' && field('Typical miss', h('select', { value: c.miss, onchange: e => { c.miss = e.target.value; app.save(); } }, MISSES.map(([v, n]) => h('option', { value: v }, n)))),
    field('Note', h('textarea', { rows: 2, value: c.note, maxlength: 2000, oninput: e => { c.note = e.target.value; app.save(); } })),
    h('button', { class: 'quiet', onclick: async () => { if (!c.active) { c.active = true; } else if (used(c)) { c.active = false; toast(`${c.name} is out of the bag. Past rounds keep it.`); } else { if (!await ask({ title: `Remove ${c.name}?`, body: 'It has no logged shots.', yes: 'Remove', danger: true })) return; data.clubs.splice(data.clubs.indexOf(c), 1); } app.save(); app.render(); } }, c.active ? 'Take out of the bag' : 'Put back in the bag')); };
  const out = data.clubs.filter(c => !c.active);
  return h('div', {}, h('h1', {}, 'My clubs'), h('p', { class: 'muted' }, 'Garmin distances are totals and include roll. Use carry for hazards.'), data.clubs.filter(c => c.active).map(card),
    h('button', { onclick: () => { let n = 1; while (data.clubs.some(c => c.name === `New club ${n}`)) n++; const c = blankClub('c' + uid(), `New club ${n}`, `New${n}`); data.clubs.splice(data.clubs.findIndex(k => k.id === 'pt') >>> 0, 0, c); app.save(); app.render(); } }, 'Add a club'),
    out.length > 0 && [h('h2', {}, 'Not in the bag'), out.map(card)]);
}
export function printView(app) {
  const { data } = app, s = data.settings, tee = data.tees.find(t => t.id === s.tee);
  const cards = [h('article', { class: 'p-card' }, h('h2', {}, 'Valley Hill Strategy Book'), h('p', {}, `${s.nines.map(nineName).join(' + ')}, ${tee.name}`), h('p', {}, 'Written before the round. Sketches are not to scale and show no green slopes.'), h('p', {}, 'Confirm the event’s policy on phones and written notes before play.')),
    h('article', { class: 'p-card' }, h('h2', {}, 'My clubs'), h('table', {}, h('tr', {}, ['Club', 'Carry', 'Total', 'Miss'].map(t => h('th', {}, t))), data.clubs.filter(c => c.active && c.id !== 'pt').map(c => h('tr', {}, [c.name, c.carry ?? '____', c.total ?? '____', c.miss || '____'].map(v => h('td', {}, String(v))))))),
    ...playingHoles(data, s.nines).map((x, i) => h('article', { class: 'p-card' }, h('header', { class: 'split' }, h('h2', {}, `${i + 1}`, h('small', {}, ` ${nineName(x.nine)} ${x.number}`)), h('span', {}, `Par ${x.par ?? '__'} · ${x.yards[tee.id] ?? '____'} yds · Hcp ${x.handicap ?? '__'}`)),
      h('div', { class: 'p-body' }, h('dl', {}, PLAN_FIELDS.map(([k, n]) => h('div', {}, h('dt', {}, n), h('dd', {}, x.plan[k] || ' '))), x.plan.carries.filter(c => !c.tee || c.tee === tee.id).map(c => h('div', {}, h('dt', {}, `Carry: ${c.label}`), h('dd', {}, String(c.yards ?? '____'))))), x.diagram.length > 0 && draw(x.diagram))))];
  const sheets = []; for (let i = 0; i < cards.length; i += 4) sheets.push(h('div', { class: 'p-sheet' }, cards.slice(i, i + 4)));
  return h('div', {}, h('div', { class: 'no-print' }, h('a', { class: 'back', href: '#/more' }, 'Back'), h('h1', {}, 'Pocket version'), h('p', {}, 'Prints today’s 18 plus your clubs on 5 letter sheets. Cut each sheet into four 4.25 × 5.5 inch cards. Set print scale to 100%.'), h('button', { class: 'primary big', onclick: () => print() }, 'Print')), h('div', { class: 'p-all' }, sheets));
}
